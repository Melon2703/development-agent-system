#!/usr/bin/env python3
"""Install or upgrade this workflow snapshot in an independent product Git repository."""

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
from validate import (
    BEGIN, END, RECEIPT, check_installation, check_instruction_override, check_structure,
    fingerprint, generated, managed_block, require, routing_digest, version,
)

LOCK = ".workflow-install.lock"


def git(root, *arguments):
    environment = os.environ.copy()
    for key in ("GIT_DIR", "GIT_COMMON_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"):
        environment.pop(key, None)
    environment["LC_ALL"] = "C"
    return subprocess.run(["git", "-C", str(root), *arguments], capture_output=True, text=True, check=False,
                          env=environment)


def git_root(path):
    result = git(path, "rev-parse", "--show-toplevel")
    if result.returncode == 0:
        return Path(result.stdout.strip()).resolve()
    require("not a git repository" in result.stderr, f"Unable to inspect Git at {path}: {result.stderr.strip()}")
    return None


def read_agents(root):
    path = root / "AGENTS.md"
    require(not path.is_symlink() and (not path.exists() or path.is_file()), "AGENTS.md must be a regular file")
    return path.read_bytes() if path.exists() else None


def add_routing(content, template):
    original = content or b""
    previous = managed_block(original)
    newline = b"\r\n" if b"\r\n" in original else b"\n"
    body = template.strip().replace(b"\r\n", b"\n").replace(b"\n", newline)
    require(body, "The AGENTS.md template is empty")
    new = newline.join((BEGIN, body, END))
    if previous:
        merged = original[:previous.start()] + new + original[previous.end():]
    else:
        require(b"workflow/readme.md" not in original.lower(),
                "AGENTS.md already references workflow/README.md outside a managed block. Review and merge this conflict first.")
        separator = b""
        if original:
            separator = newline if original.endswith(newline) else newline * 2
        merged = original + separator + new + newline
    return merged, routing_digest(new)


def publish(prepared, root, names):
    """Swap only owned paths. Restore the originals if validation or a move fails."""
    backup = prepared / "backup"
    backup.mkdir()
    handled = []
    try:
        for name in names:
            target = root / name
            handled.append(name)
            if target.exists():
                target.rename(backup / name)
            (prepared / name).rename(target)
        check_structure(root / "workflow")
        check_installation(root / "workflow")
    except BaseException:
        try:
            for name in reversed(handled):
                target = root / name
                saved = backup / name
                if not (prepared / name).exists():
                    target.rename(prepared / name)
                if saved.exists():
                    saved.rename(target)
        except OSError as error:
            raise RuntimeError(f"Rollback needs manual recovery. Keep the backup at {backup}. {error}") from error
        raise


def deploy(source, root, mode):
    source_hash = fingerprint(source)
    source_version = version(source)
    check_structure(source)
    require(root != source.parent and source.parent not in root.parents and root not in source.parents,
            "Use a product directory independent of the toolkit checkout")
    closest = next(parent for parent in (root, *root.parents) if parent.exists())
    require(closest.is_dir(), f"Product path is not a directory: {closest}")
    enclosing = git_root(closest)
    require(enclosing is None or enclosing == root, f"Product directory is inside another repository: {enclosing}")
    require(mode == "new" or enclosing == root, f"{mode} requires the root of an existing Git repository")
    root.mkdir(parents=True, exist_ok=True)
    check_instruction_override(root)
    lock = root / LOCK
    try:
        lock.mkdir()
    except FileExistsError as error:
        raise ValueError(f"Another workflow install is active or needs recovery at {lock}") from error
    try:
        target = root / "workflow"
        receipt_path = root / RECEIPT
        agents = read_agents(root)
        installed = receipt_path.exists() or receipt_path.is_symlink()
        if installed:
            require(enclosing == root, "Installed workflow must belong to the product Git repository root")
            previous = check_installation(target)
            if previous["version"] == source_version and previous["workflow_sha256"] == source_hash:
                check_structure(target)
                return f"Workflow {source_version} is already installed"
            require(mode == "upgrade", "A different workflow snapshot is installed. Use upgrade.")
            installed_version = tuple(map(int, previous["version"].split(".")))
            incoming_version = tuple(map(int, source_version.split(".")))
            require(incoming_version[0] == installed_version[0],
                    "Major workflow version changed. Review artifact/schema migration before installing it.")
            require(incoming_version > installed_version,
                    "Upgrade requires a newer snapshot version. Use Git history for an intentional rollback.")
        else:
            require(mode != "upgrade", "No managed workflow snapshot is installed. Use adopt.")
            require(not target.exists() and not target.is_symlink(), "An unmanaged workflow/ already exists. Review it before adoption.")
            require(agents is None or not managed_block(agents), "Managed AGENTS.md block exists without an installation receipt")
            if mode == "new":
                allowed = {".git", ".DS_Store", LOCK}
                require(all(path.name in allowed for path in root.iterdir()),
                        "New mode requires a fresh directory. Use adopt for an existing repository.")

        merged, block_hash = add_routing(agents, (source / "setup/agents.md").read_bytes())
        record = {"version": source_version, "workflow_sha256": source_hash, "agents_sha256": block_hash}
        prepared = Path(tempfile.mkdtemp(prefix="staging-", dir=lock))
        keep_backup = False
        try:
            copied = prepared / "workflow"
            shutil.copytree(source, copied, ignore=lambda folder, names: [name for name in names if generated(Path(name))])
            require(fingerprint(copied) == source_hash, "Source snapshot changed during installation")
            staged_agents = prepared / "AGENTS.md"
            staged_agents.write_bytes(merged)
            if agents is not None:
                shutil.copymode(root / "AGENTS.md", staged_agents)
            (prepared / RECEIPT).write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
            if installed:
                require(check_installation(target) == previous, "Installed snapshot changed during preparation")
            else:
                require(not target.exists() and not target.is_symlink() and not receipt_path.exists()
                        and not receipt_path.is_symlink(), "Destination changed during preparation")
            require(read_agents(root) == agents, "AGENTS.md changed during preparation")
            if enclosing is None:
                result = git(root, "init", "--quiet", "-b", "main", "--template=")
                require(result.returncode == 0, f"Git initialization failed: {result.stderr.strip()}")
            names = ["workflow", RECEIPT]
            if merged != agents:
                names.insert(1, "AGENTS.md")
            try:
                publish(prepared, root, names)
            except RuntimeError:
                keep_backup = True
                raise
        finally:
            if not keep_backup:
                shutil.rmtree(prepared)
        action = "Upgraded to" if installed else "Installed"
        return f"{action} workflow {source_version}"
    finally:
        if not any(lock.iterdir()):
            lock.rmdir()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("new", "adopt", "upgrade"))
    parser.add_argument("product", type=Path, help="Independent product repository root")
    args = parser.parse_args()
    source = Path(__file__).resolve().parents[1]
    try:
        require(not args.product.is_symlink(), "Product root must be a real directory")
        result = deploy(source, args.product.resolve(), args.mode)
    except (OSError, ValueError, RuntimeError) as error:
        parser.exit(1, f"Workflow install failed: {error}\n")
    print(f"{result} in {args.product.resolve()}")


if __name__ == "__main__":
    main()
