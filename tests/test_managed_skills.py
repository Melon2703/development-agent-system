"""Offline checks for managed selection, staged update, and rollback."""

import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch


SCRIPT = Path(__file__).resolve().parents[1] / "workflow/tools/skills.py"
MODULE_SPEC = importlib.util.spec_from_file_location("managed_skills", SCRIPT)
skills = importlib.util.module_from_spec(MODULE_SPEC)
MODULE_SPEC.loader.exec_module(skills)
SOURCE = "fixture/provider"
NAME = "sample-skill"
LOCATION = f"skills/{NAME}"


class ManagedSkillsTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.base = Path(directory.name)
        self.project = self.base / "product"
        self.project.mkdir()
        integration = self.base / "integrations"
        integration.mkdir()
        patch_directory = patch.object(skills, "INTEGRATIONS", integration)
        patch_directory.start()
        self.addCleanup(patch_directory.stop)
        manifest = {
            "cliPackage": "skills@1.9.0",
            "providers": {SOURCE: {"skills": {NAME: {"path": LOCATION, "files": ["detail.md"]}}}},
        }
        (integration / "managed-skills.json").write_text(json.dumps(manifest))
        self.old = self.fixture(self.base / "old", "a", "Old text")
        self.new = self.fixture(self.base / "new", "b", "New text")
        shutil.copyfile(self.old / skills.NATIVE_LOCK, integration / "selected-skills-lock.json")
        self.latest = self.new
        patch_cli = patch.object(skills, "cli", self.restore_fixture)
        patch_cli.start()
        self.addCleanup(patch_cli.stop)
        patch_update = patch.object(skills, "prepare_latest", self.update_fixture)
        patch_update.start()
        self.addCleanup(patch_update.stop)
        self.lock = self.project / skills.PROJECT_LOCK
        self.installed = self.project / skills.SKILL_DIR / NAME

    def fixture(self, root, digit, body):
        directory = root / skills.SKILL_DIR / NAME
        directory.mkdir(parents=True)
        (directory / "SKILL.md").write_text(
            f"---\nname: {NAME}\ndescription: Fixture\n---\n\n{body}\n\n[More](detail.md)\n",
        )
        (directory / "detail.md").write_text("```md\n[Example](product/doc.md)\n```\n")
        digest = hashlib.sha256()
        for file in sorted(directory.iterdir()):
            content = file.read_bytes()
            digest.update(file.name.encode() + b"\0" + str(len(content)).encode() + b"\0" + content)
        entry = {
            "source": SOURCE, "ref": digit * 40, "commit": digit * 40,
            "sourceType": "github", "skillPath": LOCATION + "/SKILL.md",
            "computedHash": digest.hexdigest(), "installMode": "copy",
        }
        (root / skills.NATIVE_LOCK).write_text(json.dumps({"version": 2, "skills": {NAME: entry}}))
        return root

    def copy_selection(self, source, target):
        shutil.copytree(source / skills.SKILL_DIR, target / skills.SKILL_DIR)
        shutil.copyfile(source / skills.NATIVE_LOCK, target / skills.NATIVE_LOCK)

    def restore_fixture(self, _manifest, directory, *_arguments):
        locked = (directory / skills.NATIVE_LOCK).read_bytes()
        source = self.old if locked == (self.old / skills.NATIVE_LOCK).read_bytes() else self.new
        self.copy_selection(source, directory)

    def update_fixture(self, _manifest, directory):
        self.copy_selection(self.latest, directory)

    def operation(self, action, *, profile=None, lock_file=None):
        options = argparse.Namespace(action=action, profile=profile, lock_file=lock_file, root=self.project)
        skills.operation(options)

    def assert_revision(self, folder):
        self.assertEqual(self.lock.read_bytes(), (folder / skills.NATIVE_LOCK).read_bytes())
        self.assertEqual(
            (self.installed / "SKILL.md").read_bytes(),
            (folder / skills.SKILL_DIR / NAME / "SKILL.md").read_bytes(),
        )
        self.assertFalse((self.project / skills.OPERATION).exists())

    def test_opt_in_update_restore_and_rollback_keep_unrelated_files(self):
        unrelated = self.project / skills.SKILL_DIR / "other"
        unrelated.mkdir(parents=True)
        (unrelated / "SKILL.md").write_text("My existing skill")
        (self.project / skills.NATIVE_LOCK).write_text('{"skills":{"other":{}}}')
        self.operation("restore", profile="selected")
        self.assert_revision(self.old)
        self.operation("restore")
        self.operation("update")
        self.operation("validate")
        self.assert_revision(self.new)
        shutil.rmtree(self.installed)
        self.operation("restore")
        self.assert_revision(self.new)
        self.operation("rollback", lock_file=self.old / skills.NATIVE_LOCK)
        self.assert_revision(self.old)
        self.assertEqual((unrelated / "SKILL.md").read_text(), "My existing skill")

    def test_rename_or_missing_companion_preserves_existing_install(self):
        self.operation("restore", profile="selected")
        (self.new / skills.SKILL_DIR / NAME / "detail.md").unlink()
        with self.assertRaisesRegex(skills.CompatibilityError, "is missing"):
            self.operation("update")
        self.assert_revision(self.old)
        lock = self.new / skills.NATIVE_LOCK
        lock.write_text('{"version":2,"skills":{}}')
        with self.assertRaisesRegex(skills.CompatibilityError, "selection changed"):
            self.operation("update")
        self.assert_revision(self.old)

    def test_provider_failure_preserves_existing_install(self):
        self.operation("restore", profile="selected")
        with patch.object(skills, "prepare_latest", side_effect=skills.CompatibilityError("upstream unavailable")):
            with self.assertRaisesRegex(skills.CompatibilityError, "upstream unavailable"):
                self.operation("update")
        self.assert_revision(self.old)

    def test_malformed_lock_or_parallel_operation_fails_before_writes(self):
        self.lock.write_text("[]")
        with self.assertRaisesRegex(skills.CompatibilityError, "JSON object"):
            self.operation("restore")
        self.assertEqual(self.lock.read_text(), "[]")
        self.lock.unlink()
        (self.project / skills.OPERATION).mkdir()
        with self.assertRaisesRegex(skills.CompatibilityError, "Another operation"):
            self.operation("restore", profile="selected")
        self.assertFalse(self.installed.exists())

    def test_duplicate_or_locally_modified_skill_is_never_overwritten(self):
        self.installed.mkdir(parents=True)
        definition = self.installed / "SKILL.md"
        definition.write_text("User's own skill")
        with self.assertRaisesRegex(skills.CompatibilityError, "installed outside this lock"):
            self.operation("restore", profile="selected")
        self.assertEqual(definition.read_text(), "User's own skill")
        shutil.rmtree(self.installed)
        self.operation("restore", profile="selected")
        original = definition.read_text()
        definition.write_text(original + "\n# User edit\n")
        with self.assertRaisesRegex(skills.CompatibilityError, "differs from"):
            self.operation("update")
        self.assertEqual(definition.read_text(), original + "\n# User edit\n")

    def test_failed_promotion_rolls_back_owned_targets(self):
        self.operation("restore", profile="selected")
        rename = Path.rename

        def fail_promoting_lock(source, target):
            if source.parent.name == "incoming" and target.name == skills.PROJECT_LOCK:
                raise OSError("injected write failure")
            return rename(source, target)

        with patch.object(Path, "rename", fail_promoting_lock):
            with self.assertRaisesRegex(OSError, "injected write failure"):
                self.operation("update")
        self.assert_revision(self.old)


if __name__ == "__main__":
    unittest.main()
