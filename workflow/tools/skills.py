#!/usr/bin/env python3
"""Stage and verify the optional Codex skill set using the upstream Skills CLI."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

INTEGRATIONS = Path(__file__).resolve().parents[1] / "integrations"
PROFILES = {"selected": "selected-skills-lock.json"}
PROJECT_LOCK = ".workflow-skills-lock.json"
NATIVE_LOCK = "skills-lock.json"
SKILL_DIR = Path(".agents/skills")
OPERATION = ".workflow-skills-operation"
COMMIT = re.compile(r"[0-9a-f]{40}")
HASH = re.compile(r"[0-9a-f]{64}")
SKILL_CALL = re.compile(
    r"""(?:call|invoke|run)\s+(?:(?:the\s+)?Skill(?:\s+tool)?(?:\s+with)?\s+)["'`]([a-z][a-z\d-]+)["'`]""",
    re.IGNORECASE,
)
LOCAL_LINK = re.compile(r"\]\(([^)\s]+)\)")


class CompatibilityError(Exception):
    pass


def read_json(file):
    if file.is_symlink() or not file.is_file():
        raise CompatibilityError(f"Expected a regular file at {file}")
    try:
        data = json.loads(file.read_text(encoding="utf-8"))
    except ValueError as error:
        raise CompatibilityError(f"Invalid JSON in {file}: {error}") from error
    if not isinstance(data, dict):
        raise CompatibilityError(f"Expected a JSON object in {file}")
    return data


def run(command, directory=None, *, capture=False, package_cache=None):
    environment = dict(os.environ, DISABLE_TELEMETRY="1", DO_NOT_TRACK="1", GIT_TERMINAL_PROMPT="0")
    if package_cache is not None:
        environment.setdefault("npm_config_cache", str(package_cache))
    result = subprocess.run(
        command, cwd=directory, env=environment, check=False, timeout=180,
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.PIPE if capture else None,
    )
    if result.returncode:
        detail = (result.stderr + result.stdout)[-2500:].decode(errors="replace").strip() if capture else ""
        raise CompatibilityError(f"{command[0]} exited {result.returncode}: {detail or 'see output above'}")
    return result.stdout if capture else None


def cli(manifest, directory, *arguments):
    run(
        ["npx", "--yes", "--ignore-scripts", "--package", manifest["cliPackage"], "skills", *arguments],
        directory, capture=True, package_cache=directory / ".npm-cache",
    )


def selected_specs(manifest):
    specs = {}
    for source, provider in manifest["providers"].items():
        for name, spec in provider["skills"].items():
            if name in specs or not re.fullmatch(r"[a-z][a-z0-9-]+", name):
                raise CompatibilityError(f"Duplicate or invalid selected skill {name}")
            specs[name] = (source, spec)
    for name, (_, spec) in specs.items():
        missing = set(spec.get("skills", ())) - specs.keys()
        if missing:
            raise CompatibilityError(f"{name} is missing companion skill(s) {sorted(missing)}")
    return specs


def check_lock(lock, specs):
    if lock.get("version") != 2 or not isinstance(lock.get("skills"), dict):
        raise CompatibilityError("Expected Skills CLI lock format v2")
    entries = lock["skills"]
    if set(entries) != set(specs):
        raise CompatibilityError(
            f"Skill selection changed (missing {sorted(set(specs) - entries.keys())}, "
            f"unexpected {sorted(entries.keys() - set(specs))})"
        )
    commits = {}
    for name, entry in entries.items():
        source, spec = specs[name]
        if not isinstance(entry, dict):
            raise CompatibilityError(f"Expected a lock entry object for {name}")
        revision = entry.get("commit", "")
        folder_hash = entry.get("computedHash", "")
        expected = {
            "source": source, "ref": revision, "sourceType": "github",
            "skillPath": spec["path"] + "/SKILL.md", "installMode": "copy",
        }
        if (
            not isinstance(revision, str) or not COMMIT.fullmatch(revision)
            or not isinstance(folder_hash, str) or not HASH.fullmatch(folder_hash)
            or set(entry) != set(expected) | {"commit", "computedHash"}
            or any(entry.get(key) != value for key, value in expected.items())
        ):
            raise CompatibilityError(f"{name} has an unexpected source, revision, path, or lock format")
        if commits.setdefault(source, revision) != revision:
            raise CompatibilityError(f"{source} is locked at multiple revisions")
    return entries


def file_hash(directory, spec):
    """Calculate the v2 Skills CLI content hash after verifying the installed files."""
    if directory.is_symlink() or not directory.is_dir():
        raise CompatibilityError(f"Missing or unsafe installed directory {directory}")
    entries = {}
    reviewed = spec.get("executables", {})
    for file in sorted(directory.rglob("*")):
        relative = file.relative_to(directory).as_posix()
        if file.is_symlink() or any(part.startswith(".") for part in file.relative_to(directory).parts):
            raise CompatibilityError(f"Unexpected hidden entry or symlink {file}")
        if file.is_dir():
            continue
        if not file.is_file():
            raise CompatibilityError(f"Unexpected special file {file}")
        content = file.read_bytes()
        if relative in reviewed:
            if hashlib.sha256(content).hexdigest() != reviewed[relative]:
                raise CompatibilityError(f"Executable companion changed and needs review: {file}")
        elif file.suffix.lower() != ".md" and relative != "agents/openai.yaml":
            raise CompatibilityError(f"Unreviewed companion file {file}")
        elif content.startswith(b"#!") or (file.stat().st_mode & 0o111):
            raise CompatibilityError(f"Unexpected executable {file}")
        if b"\0" in content:
            raise CompatibilityError(f"Expected a text companion at {file}")
        entries[relative] = content.replace(b"\r\n", b"\n")
    required = {"SKILL.md", *spec.get("files", ()), *reviewed}
    if required - entries.keys():
        raise CompatibilityError(f"{directory.name} is missing {sorted(required - entries.keys())}")

    main = entries["SKILL.md"].decode("utf-8")
    headers = main.split("---\n", 2)
    if len(headers) != 3 or headers[0] or not re.search(
        rf"^name:\s*{re.escape(directory.name)}\s*$", headers[1], re.MULTILINE,
    ) or not re.search(r"^description:\s*\S", headers[1], re.MULTILINE):
        raise CompatibilityError(f"{directory.name} no longer has compatible skill frontmatter")
    if re.search(r"^(?:allowed-tools|dependencies|compatibility|disable-model-invocation):", headers[1], re.M):
        raise CompatibilityError(f"{directory.name} has new capability or invocation constraints")
    for relative, content in entries.items():
        decoded = content.decode("utf-8")
        if relative == "agents/openai.yaml" and re.search(r"^\S[^\n]*:", decoded, re.M):
            if any(not line.startswith("interface:") for line in decoded.splitlines() if line and not line[0].isspace()):
                raise CompatibilityError(f"{directory.name} has new client metadata requiring review")
        if not relative.endswith(".md"):
            continue
        prose = re.sub(r"^`{3,}[^\n]*\n.*?^`{3,}[ \t]*$", "", decoded, flags=re.M | re.S)
        calls = set(SKILL_CALL.findall(prose))
        if calls - set(spec.get("skills", ())):
            raise CompatibilityError(f"{directory.name} calls an unapproved skill: {sorted(calls - set(spec.get('skills', ())))}")
        for link in LOCAL_LINK.findall(prose):
            local = link.split("#", 1)[0]
            if local and ":" not in local and not local.startswith("/") and Path(local).suffix in {".md", ".sh", ".yaml"}:
                target = (directory / relative).parent / local
                try:
                    contained = target.resolve().relative_to(directory.resolve()).as_posix()
                except ValueError:
                    contained = None
                if contained not in entries:
                    raise CompatibilityError(f"{directory.name} has a missing or external companion link: {link}")
    digest = hashlib.sha256()
    for name in sorted(entries, key=lambda item: item.encode("utf-8")):
        content = entries[name]
        digest.update(name.encode("utf-8") + b"\0" + str(len(content)).encode() + b"\0" + content)
    return digest.hexdigest()


def check_install(skill_root, specs, entries, *, allow_missing=False):
    for name, (_, spec) in specs.items():
        directory = skill_root / name
        if allow_missing and not directory.exists() and not directory.is_symlink():
            continue
        if file_hash(directory, spec) != entries[name]["computedHash"]:
            raise CompatibilityError(f"{name} differs from its recorded lock at {directory}")


def check_project(root, specs, active):
    for folder in (root / ".agents", root / SKILL_DIR):
        if folder.is_symlink() or (folder.exists() and not folder.is_dir()):
            raise CompatibilityError(f"Expected an ordinary directory or empty path at {folder}")
    if not active:
        for name in specs:
            target = root / SKILL_DIR / name
            if target.exists() or target.is_symlink():
                raise CompatibilityError(f"{target} is already installed outside this lock")
    for definition in (root / SKILL_DIR).glob("*/SKILL.md"):
        if definition.parent.name in specs or definition.is_symlink() or definition.parent.is_symlink():
            continue
        if not definition.is_file():
            continue
        text = definition.read_text(encoding="utf-8", errors="replace")
        headers = text.split("---\n", 2)
        if len(headers) != 3 or headers[0]:
            continue
        declared = re.search(r"^name:\s*[\x22\x27]?([a-z][a-z0-9-]+)", headers[1], re.M)
        if declared and declared.group(1) in specs:
            raise CompatibilityError(f"{definition} also declares the managed name {declared.group(1)}")
    other_lock = root / NATIVE_LOCK
    if other_lock.exists() or other_lock.is_symlink():
        other_entries = read_json(other_lock).get("skills", {})
        if not isinstance(other_entries, dict):
            raise CompatibilityError(f"Expected a skills object in {other_lock}")
        overlap = other_entries.keys() & specs.keys()
        if overlap:
            raise CompatibilityError(f"Unrelated {NATIVE_LOCK} also claims {sorted(overlap)}")
    roots = {root / ".codex/skills", Path.home() / ".agents/skills", Path.home() / ".codex/skills"}
    codex_home = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex"))
    roots.add(codex_home / "skills")
    for candidate_root in sorted(roots):
        for name in sorted(specs):
            candidate = candidate_root / name
            if (candidate / "SKILL.md").is_file():
                print(f"Possible duplicate {name} at {candidate}; select the version explicitly in the client.", file=sys.stderr)
    plugin_names = {
        candidate.parent.name for candidate in
        (codex_home / "plugins/cache").glob("*/*/*/skills/**/SKILL.md")
    } & specs.keys()
    if plugin_names:
        print(f"Cached plugins also provide {', '.join(sorted(plugin_names))}; check the active client and use exact references.", file=sys.stderr)


def prepare_latest(manifest, directory):
    for source, provider in manifest["providers"].items():
        remote = f"https://github.com/{source}"
        result = run(["git", "ls-remote", remote + ".git", "HEAD"], capture=True)
        revision, _, ref = result.decode().strip().partition("\t")
        if ref != "HEAD" or not COMMIT.fullmatch(revision):
            raise CompatibilityError(f"Could not resolve Git HEAD for {source}")
        license_body = run([
            "curl", "--fail", "--silent", "--show-error", "--location", "--max-time", "45",
            f"https://raw.githubusercontent.com/{source}/{revision}/LICENSE",
        ], capture=True)
        if license_body != (INTEGRATIONS / provider["license"]).read_bytes():
            raise CompatibilityError(f"The upstream license changed for {source}; review before updating")
        cli(manifest, directory, "add", f"{remote}/tree/{revision}",
            "--skill", *provider["skills"], "--agent", "codex", "--yes", "--copy")
        entries = read_json(directory / NATIVE_LOCK)["skills"]
        if any(entries.get(name, {}).get("commit") != revision for name in provider["skills"]):
            raise CompatibilityError(f"Skills missing, renamed, or resolved to an unexpected revision in {source}")


def publish(root, prepared, specs, changed, transaction):
    """Replace only owned targets, keeping recoverable copies until commit."""
    targets = {
        root / SKILL_DIR / name: prepared / SKILL_DIR / name for name in changed
    }
    incoming_lock = prepared / NATIVE_LOCK
    project_lock = root / PROJECT_LOCK
    if not project_lock.exists() or incoming_lock.read_bytes() != project_lock.read_bytes():
        targets[project_lock] = incoming_lock
    if not targets:
        return
    replacements = transaction / "incoming"
    backups = transaction / "previous"
    replacements.mkdir()
    backups.mkdir()
    for index, (target, incoming) in enumerate(targets.items()):
        staged = replacements / str(index)
        if incoming.is_dir():
            shutil.copytree(incoming, staged)
        else:
            shutil.copyfile(incoming, staged)
    (transaction / "targets.json").write_text(
        json.dumps([target.relative_to(root).as_posix() for target in targets], indent=2),
        encoding="utf-8",
    )
    changed_targets = []
    created = []
    try:
        for directory in (root / ".agents", root / SKILL_DIR):
            if not directory.exists():
                directory.mkdir()
                created.append(directory)
        for index, target in enumerate(targets):
            backup = backups / str(index)
            if target.exists():
                target.rename(backup)
            changed_targets.append((index, target))
            (replacements / str(index)).rename(target)
        entries = check_lock(read_json(project_lock), specs)
        check_install(root / SKILL_DIR, specs, entries)
    except BaseException:
        for index, target in reversed(changed_targets):
            if target.is_dir():
                shutil.rmtree(target)
            elif target.exists():
                target.unlink()
            backup = backups / str(index)
            if backup.exists():
                backup.rename(target)
        for directory in reversed(created):
            directory.rmdir()
        raise


def operation(args):
    root = args.root.resolve(strict=True)
    manifest = read_json(INTEGRATIONS / "managed-skills.json")
    specs = selected_specs(manifest)
    lock = root / PROJECT_LOCK
    seed = INTEGRATIONS / PROFILES["selected"]
    check_lock(read_json(seed), specs)
    active = lock.exists() or lock.is_symlink()
    if args.profile and args.action != "restore":
        raise CompatibilityError("--profile is only used by restore to opt in")
    if bool(args.lock_file) != (args.action == "rollback"):
        raise CompatibilityError("Rollback requires --lock-file with an earlier managed lock")
    if args.action == "validate" and not active:
        print("Seed lock and capability selection are valid. Managed skills are optional and inactive here.")
        return
    if not active and not args.profile:
        raise CompatibilityError("No managed lock. Opt in with restore --profile selected.")
    current = check_lock(read_json(lock if active else seed), specs)
    if args.lock_file:
        check_lock(read_json(args.lock_file), specs)
    check_project(root, specs, active)
    if active:
        check_install(root / SKILL_DIR, specs, current, allow_missing=args.action != "validate")
    if args.action == "validate":
        print(f"{len(specs)} locked skills match their installed files.")
        return
    if args.action == "restore" and active and all((root / SKILL_DIR / name).is_dir() for name in specs):
        print("Already current at the recorded revisions.")
        return

    transaction = root / OPERATION
    try:
        transaction.mkdir()
    except FileExistsError as error:
        raise CompatibilityError(f"Another operation or interrupted recovery owns {transaction}") from error
    try:
        with tempfile.TemporaryDirectory(prefix="workflow-skill-build-") as staged:
            directory = Path(staged)
            if args.action in ("restore", "rollback"):
                restore_lock = args.lock_file or (lock if active else seed)
                shutil.copyfile(restore_lock, directory / NATIVE_LOCK)
                cli(manifest, directory, "install", "--frozen-lockfile", "--agent", "codex")
            else:
                prepare_latest(manifest, directory)
            candidate = check_lock(read_json(directory / NATIVE_LOCK), specs)
            check_install(directory / SKILL_DIR, specs, candidate)
            # The install may have taken time. Recheck ownership and actor changes before promotion.
            check_project(root, specs, active)
            if active:
                if check_lock(read_json(lock), specs) != current:
                    raise CompatibilityError("Managed lock changed during the operation")
                check_install(root / SKILL_DIR, specs, current, allow_missing=True)
            elif lock.exists() or lock.is_symlink():
                raise CompatibilityError("A managed lock appeared during the operation")
            changed = [
                name for name in sorted(specs)
                if not (root / SKILL_DIR / name).is_dir() or current[name] != candidate[name]
            ]
            publish(root, directory, specs, changed, transaction)
            for source in manifest["providers"]:
                revision = next(entry["commit"] for entry in candidate.values() if entry["source"] == source)
                print(f"{source} at {revision}")
    except BaseException:
        if (transaction / "previous").is_dir() and any((transaction / "previous").iterdir()):
            print(f"Recovery copies retained at {transaction}", file=sys.stderr)
            raise
        shutil.rmtree(transaction)
        raise
    else:
        shutil.rmtree(transaction)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("restore", "update", "rollback", "validate"))
    parser.add_argument("--profile", choices=sorted(PROFILES), help="Select the seed profile during first restore")
    parser.add_argument("--root", type=Path, default=Path.cwd(), help="Product project root")
    parser.add_argument("--lock-file", type=Path, help="Earlier lock file to apply in rollback")
    args = parser.parse_args()
    try:
        operation(args)
    except (CompatibilityError, OSError, ValueError, KeyError, TypeError, subprocess.TimeoutExpired) as error:
        print(f"Managed skills: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
