"""Isolated smoke and conflict tests for snapshot distribution."""

import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
RECEIPT = ".workflow-install.json"


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.cleanup = tempfile.TemporaryDirectory()
        self.addCleanup(self.cleanup.cleanup)
        self.scratch = Path(self.cleanup.name).resolve()
        self.source = self.scratch / "toolkit"
        self.product = self.scratch / "product"
        self.workflow = self.source / "workflow"
        shutil.copytree(ROOT / "workflow", self.workflow)
        (self.workflow / ".DS_Store").write_bytes(b"local metadata")

    def command(self, *args, success=True, cwd=None):
        result = subprocess.run(args, cwd=cwd, capture_output=True, text=True)
        if success:
            self.assertEqual(result.returncode, 0, msg=result.stdout + result.stderr)
        else:
            self.assertNotEqual(result.returncode, 0, msg=result.stdout + result.stderr)
        return result.stdout + result.stderr

    def install_snapshot(self, mode, success=True, product=None):
        installer = self.workflow / "tools/install.py"
        return self.command(sys.executable, str(installer), mode, str(product or self.product), success=success)

    def git(self, *args):
        return self.command("git", "-C", str(self.product), *args)

    def validate_snapshot(self, success=True):
        return self.command(sys.executable, str(self.product / "workflow/tools/validate.py"), "--installed",
                            success=success, cwd=self.product)

    def upgrade_source(self, version="1.1.0"):
        (self.workflow / "VERSION").write_text(version + "\n", encoding="utf-8")
        with (self.workflow / "README.md").open("a", encoding="utf-8") as handle:
            handle.write("\nNew release notes.\n")

    def test_clean_install_repeat_and_use_without_source(self):
        self.install_snapshot("new")
        self.assertEqual(self.git("branch", "--show-current").strip(), "main")
        self.assertFalse((self.product / "workflow/.DS_Store").exists())
        self.assertFalse((self.product / "archive").exists())
        receipt_path = self.product / RECEIPT
        receipt = receipt_path.read_bytes()
        self.assertIn("already installed", self.install_snapshot("new"))
        self.assertEqual(receipt, receipt_path.read_bytes())
        self.git("add", "AGENTS.md", RECEIPT, "workflow")
        self.git("-c", "user.name=Snapshot Fixture", "-c", "user.email=fixture@example.invalid",
                 "commit", "-qm", "Install product workflow")
        clone = self.scratch / "other-device"
        self.command("git", "clone", "-q", str(self.product), str(clone))
        self.source.rename(self.scratch / "toolkit-unavailable")
        self.product = clone
        receipt_path = clone / RECEIPT
        self.assertIn("artifact types", self.validate_snapshot())
        receipt_path.unlink()
        self.assertIn("receipt", self.validate_snapshot(success=False))

    def test_adopt_preserves_git_instructions_skills_and_untracked_files(self):
        self.product.mkdir()
        self.git("init", "-q", "-b", "main")
        instructions = self.product / "AGENTS.md"
        original = b"# Product rules\r\n\r\nProtect existing behavior.\r\n"
        instructions.write_bytes(original)
        self.git("add", "AGENTS.md")
        self.git("-c", "user.name=Snapshot Fixture", "-c", "user.email=fixture@example.invalid",
                 "commit", "-qm", "Initial product")
        head = self.git("rev-parse", "HEAD")
        unrelated = self.product / ".agents/skills/custom/SKILL.md"
        unrelated.parent.mkdir(parents=True)
        unrelated.write_text("unrelated skill", encoding="utf-8")
        record = self.product / "work.md"
        record.write_text("untracked decisions\n", encoding="utf-8")
        self.install_snapshot("adopt")
        self.install_snapshot("adopt")
        self.assertEqual(self.git("rev-parse", "HEAD"), head)
        self.assertTrue(instructions.read_bytes().startswith(original))
        self.assertEqual(instructions.read_bytes().count(b"development-agent-system:begin"), 1)
        self.assertEqual(unrelated.read_text(encoding="utf-8"), "unrelated skill")
        self.assertEqual(record.read_text(encoding="utf-8"), "untracked decisions\n")
        self.validate_snapshot()

    def test_conflicts_leave_unmanaged_files_untouched(self):
        self.product.mkdir()
        self.git("init", "-q")
        instructions = self.product / "AGENTS.md"
        original = b"Existing route to [workflow](workflow/README.md).\n"
        instructions.write_bytes(original)
        self.assertIn("already references", self.install_snapshot("adopt", success=False))
        self.assertEqual(instructions.read_bytes(), original)
        self.assertFalse((self.product / "workflow").exists())
        existing = self.product / "workflow"
        existing.mkdir()
        marker = existing / "local.md"
        marker.write_text("existing workflow", encoding="utf-8")
        self.assertIn("unmanaged workflow", self.install_snapshot("adopt", success=False))
        self.assertEqual(marker.read_text(encoding="utf-8"), "existing workflow")
        self.assertFalse((self.product / RECEIPT).exists())

    def test_root_instruction_override_blocks_adoption_and_validation(self):
        self.product.mkdir()
        self.git("init", "-q")
        override = self.product / "AGENTS.override.md"
        override.write_text("Active product rules\n", encoding="utf-8")
        self.assertIn("takes precedence", self.install_snapshot("adopt", success=False))
        self.assertEqual(override.read_text(encoding="utf-8"), "Active product rules\n")
        self.assertFalse((self.product / RECEIPT).exists())
        override.unlink()
        self.install_snapshot("adopt")
        override.write_text("Active product rules\n", encoding="utf-8")
        self.assertIn("takes precedence", self.validate_snapshot(success=False))

    def test_gits_line_ending_conversion_preserves_snapshot_identity(self):
        self.install_snapshot("new")
        for path in [self.product / "AGENTS.md", *(self.product / "workflow").rglob("*.md")]:
            path.write_bytes(path.read_bytes().replace(b"\n", b"\r\n"))
        self.validate_snapshot()
        self.assertIn("already installed", self.install_snapshot("new"))

    def test_upgrade_preserves_product_changes_and_detects_local_snapshot_changes(self):
        self.install_snapshot("new")
        path = self.product / "AGENTS.md"
        existing = path.read_bytes()
        outside_block = b"\n# Local conventions\nKeep the source formatter.\n"
        path.write_bytes(existing + outside_block)
        self.upgrade_source()
        self.assertIn("Use upgrade", self.install_snapshot("adopt", success=False))
        self.assertIn("Upgraded to workflow 1.1.0", self.install_snapshot("upgrade"))
        self.assertTrue(path.read_bytes().endswith(outside_block))
        self.assertEqual(json.loads((self.product / RECEIPT).read_text())["version"], "1.1.0")
        self.validate_snapshot()
        readme = self.product / "workflow/README.md"
        with readme.open("a", encoding="utf-8") as handle:
            handle.write("\nLocal change.\n")
        self.upgrade_source(version="1.2.0")
        self.assertIn("local changes", self.install_snapshot("upgrade", success=False))
        self.assertIn("Local change.", readme.read_text(encoding="utf-8"))
        self.assertEqual(json.loads((self.product / RECEIPT).read_text())["version"], "1.1.0")

    def test_changed_block_schema_and_nested_repo_are_rejected(self):
        self.install_snapshot("new")
        instructions = self.product / "AGENTS.md"
        original = instructions.read_bytes()
        instructions.write_bytes(original.replace(b"workflow/README.md", b"workflow/changed.md"))
        self.upgrade_source()
        self.assertIn("block has local changes", self.install_snapshot("upgrade", success=False))
        instructions.write_bytes(original)
        self.upgrade_source(version="2.0.0")
        self.assertIn("artifact/schema", self.install_snapshot("upgrade", success=False))
        self.validate_snapshot()
        nested = self.product / "nested"
        self.assertIn("inside another repository", self.install_snapshot("new", success=False, product=nested))
        self.assertFalse(nested.exists())

    def test_broken_source_aborts_without_initializing_product(self):
        with (self.workflow / "README.md").open("a", encoding="utf-8") as handle:
            handle.write("\n[Broken](missing.md)\n")
        self.assertIn("broken link", self.install_snapshot("new", success=False))
        self.assertFalse(self.product.exists())

    def test_publication_failure_restores_original_files(self):
        self.install_snapshot("new")
        installed_readme = self.product / "workflow/README.md"
        installed_receipt = self.product / RECEIPT
        original_readme = installed_readme.read_bytes()
        original_receipt = installed_receipt.read_bytes()
        self.upgrade_source()
        program = """
from pathlib import Path
import sys
sys.path.insert(0, sys.argv[1])
import install
root = Path(sys.argv[2])
source = Path(sys.argv[1]).parent
check = install.check_structure
def fail_new_install(workflow):
    if workflow == root / "workflow" and install.version(workflow) == "1.1.0":
        raise ValueError("controlled post-publication failure")
    return check(workflow)
install.check_structure = fail_new_install
install.deploy(source, root, "upgrade")
"""
        failure = self.command(sys.executable, "-B", "-c", program, str(self.workflow / "tools"), str(self.product),
                               success=False)
        self.assertIn("controlled post-publication failure", failure)
        self.assertEqual(installed_readme.read_bytes(), original_readme)
        self.assertEqual(installed_receipt.read_bytes(), original_receipt)
        self.assertFalse((self.product / ".workflow-install.lock").exists())
        self.validate_snapshot()


if __name__ == "__main__":
    unittest.main()
