#!/usr/bin/env python3
"""Check the documented workflow structure and, when installed, its receipt."""

import argparse
from collections import defaultdict, deque
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit

RECEIPT = ".workflow-install.json"
BEGIN = b"<!-- development-agent-system:begin -->"
END = b"<!-- development-agent-system:end -->"
VERSION_PATTERN = r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)"
IDENTIFIER = r"[a-z][a-z0-9]*(?:-[a-z0-9]+)+"
LINKS = re.compile(r"\[[^\]\n]+\]\(([^()\s]+)\)")
OUTCOMES = {"blocked", "complete"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def version(workflow):
    value = (workflow / "VERSION").read_text(encoding="utf-8").strip()
    require(re.fullmatch(VERSION_PATTERN, value), f"Invalid workflow version: {value!r}")
    return value


def generated(path):
    return path.name in {".DS_Store", "__pycache__"} or path.suffix == ".pyc"


def inventory(workflow):
    """List the distributable tree. Reject links and unrecognized hidden material."""
    require(workflow.is_dir() and not workflow.is_symlink(), f"Expected a real directory: {workflow}")
    paths = set()

    def visit(folder):
        for path in folder.iterdir():
            if generated(path):
                continue
            relative = path.relative_to(workflow)
            require(not path.name.startswith("."), f"Unexpected hidden snapshot content: {relative}")
            require(not path.is_symlink(), f"Symlink in workflow snapshot: {relative}")
            require(path.is_file() or path.is_dir(), f"Unsupported snapshot entry: {relative}")
            paths.add(relative)
            if path.is_dir():
                visit(path)

    visit(workflow)
    return paths


def fingerprint(workflow):
    digest = sha256()
    for relative in sorted(inventory(workflow)):
        path = workflow / relative
        digest.update(b"D" if path.is_dir() else b"F")
        digest.update(relative.as_posix().encode("utf-8") + b"\0")
        if path.is_file():
            content = path.read_bytes()
            if path.suffix in {".md", ".py", ".json"} or path.name == "VERSION":
                content = content.replace(b"\r\n", b"\n")
            digest.update(sha256(content).digest())
    return digest.hexdigest()


def managed_block(content):
    if BEGIN not in content and END not in content:
        return None
    require(content.count(BEGIN) == content.count(END) == 1, "Conflicting AGENTS.md routing markers")
    pattern = re.compile(rb"^" + re.escape(BEGIN) + rb"\r?$.*?^" + re.escape(END) + rb"(?=\r?$)", re.M | re.S)
    match = pattern.search(content)
    require(match, "Malformed AGENTS.md routing block")
    return match


def routing_digest(block):
    return sha256(block.replace(b"\r\n", b"\n")).hexdigest()


def check_instruction_override(root):
    override = root / "AGENTS.override.md"
    require(not override.exists() and not override.is_symlink(),
            "Root AGENTS.override.md takes precedence in Codex. Review and reconcile it before installing.")


def read_receipt(path):
    require(path.is_file() and not path.is_symlink(), f"Expected a regular receipt: {path.name}")
    receipt = json.loads(path.read_text(encoding="utf-8"))
    require(isinstance(receipt, dict), f"{path.name} must be a JSON object")
    require(receipt.keys() == {"version", "workflow_sha256", "agents_sha256"}, f"Unknown fields in {path.name}")
    require(isinstance(receipt["version"], str) and re.fullmatch(VERSION_PATTERN, receipt["version"]),
            f"Invalid version in {path.name}")
    for key in ("workflow_sha256", "agents_sha256"):
        require(isinstance(receipt[key], str) and re.fullmatch(r"[0-9a-f]{64}", receipt[key]),
                f"Invalid {key} in {path.name}")
    return receipt


def check_installation(workflow):
    root = workflow.parent
    check_instruction_override(root)
    receipt = read_receipt(root / RECEIPT)
    require(receipt["version"] == version(workflow), "Installed workflow version differs from its receipt")
    require(receipt["workflow_sha256"] == fingerprint(workflow),
            "Installed workflow has local changes. Preserve and review them before upgrading.")
    agents = root / "AGENTS.md"
    require(agents.is_file() and not agents.is_symlink(), "Installed AGENTS.md is missing or is a symlink")
    match = managed_block(agents.read_bytes())
    require(match and routing_digest(match[0]) == receipt["agents_sha256"],
            "Managed AGENTS.md block has local changes. Preserve and review them before upgrading.")
    content = match.string
    remainder = content[:match.start()] + content[match.end():]
    require(b"workflow/readme.md" not in remainder.lower(),
            "AGENTS.md contains an additional workflow route outside the managed block. Review and merge this conflict.")
    return receipt


def slug(value):
    return re.sub(r"[^\w\- ]", "", value.lower(), flags=re.UNICODE).replace(" ", "-")


def headings(text):
    anchors = set()
    for title in re.findall(r"^#{1,6} (.+)$", text, re.M):
        anchor = slug(title.strip())
        duplicate = 0
        candidate = anchor
        while candidate in anchors:
            duplicate += 1
            candidate = f"{anchor}-{duplicate}"
        anchors.add(candidate)
    return anchors


def document(path):
    text = path.read_text(encoding="utf-8")
    return re.sub(r"^```[^\n]*\n.*?^```[ \t]*$", "", text, flags=re.M | re.S)


def section(text, name):
    match = re.search(rf"^## {re.escape(name)}\s*\n(.*?)(?=^## |\Z)", text, flags=re.M | re.S)
    require(match and match[1].strip(), f"Missing or empty section: {name}")
    return match[1]


def reachable(initial, routes):
    seen = set(initial)
    pending = deque(initial)
    while pending:
        for destination in routes.get(pending.popleft(), ()):
            if destination not in seen:
                seen.add(destination)
                pending.append(destination)
    return seen


def check_structure(workflow):
    version(workflow)
    files = inventory(workflow)
    documents = {workflow / path: document(workflow / path) for path in files if path.suffix == ".md"}
    router = workflow / "README.md"
    template = workflow / "setup/agents.md"
    require(router in documents and template in documents, "Missing workflow router or AGENTS.md template")
    stages = {path.stem: path for path in documents if path.parent == workflow / "stages"}
    require(stages, "No workflow stage files")
    policies = {path for path in documents if path.parent == workflow / "policies"}
    require(policies, "No workflow policy files")
    links = 0

    def resolve(source, raw):
        parsed = urlsplit(raw)
        if parsed.scheme in {"https", "http", "mailto"}:
            return None, None
        require(not parsed.scheme and not parsed.netloc and not parsed.query, f"{source.name}: invalid link {raw}")
        origin = workflow.parent if source == template else source.parent
        target = (origin / unquote(parsed.path)).resolve() if parsed.path else source
        require(target == workflow or workflow in target.parents, f"{source.name}: link leaves workflow: {raw}")
        require(target == workflow or target.relative_to(workflow) in files, f"{source.name}: broken link {raw}")
        if parsed.fragment:
            require(target in documents and unquote(parsed.fragment) in headings(documents[target]),
                    f"{source.name}: broken anchor {raw}")
        return target, unquote(parsed.fragment)

    for path, text in documents.items():
        for raw in LINKS.findall(text):
            if resolve(path, raw)[0] is not None:
                links += 1

    def linked_paths(path, text):
        return {target for raw in LINKS.findall(text) if (target := resolve(path, raw)[0])}

    require(router in linked_paths(template, documents[template]) or "`workflow/README.md`" in documents[template],
            "AGENTS.md template must point to workflow/README.md")
    index = linked_paths(router, section(documents[router], "Stage index"))
    require(index == set(stages.values()), "Router stage index differs from stage files")
    listed_policies = linked_paths(router, section(documents[router], "Shared policies"))
    require(policies <= listed_policies, "Router omits a shared policy")
    entries = {path.stem for path in linked_paths(router, section(documents[router], "Start here"))
               if path in stages.values()}
    require(entries >= {"product-framing", "feature-intake", "maintenance"}, "Router omits a required entry point")
    routes = {}
    consumed = {}
    produced = set()
    for stage, path in sorted(stages.items()):
        text = documents[path]
        header = re.search(r"^\*\*ID\*\* `([a-z][a-z0-9-]*)` · \*\*Owner\*\* (.+)$", text, re.M)
        require(header and header[1] == stage, f"{path.name}: ID/owner header missing or ID differs from filename")
        try:
            inputs = section(text, "Inputs")
            rules = section(text, "Preconditions and policies")
            for name in ("Procedure", "Acceptance and approval", "Stop and parallel work"):
                section(text, name)
            output = section(text, "Outputs")
            routing = section(text, "Routing")
        except ValueError as error:
            raise ValueError(f"{path.name}: {error}") from error
        require(linked_paths(path, rules) & policies, f"{path.name}: no applicable policy link")
        output_ids = set(re.findall(r"^- `(" + IDENTIFIER + r")`", output, re.M))
        require(output_ids, f"{path.name}: no machine-readable output identifier")
        produced.update(output_ids)
        consumed[stage] = set(re.findall(r"`(" + IDENTIFIER + r")`", inputs))
        outcomes = [row for row in routing.splitlines() if row.startswith("|")][2:]
        require(outcomes, f"{path.name}: no routing rows")
        destinations = set()
        for row in outcomes:
            row_destinations = set()
            for raw in LINKS.findall(row):
                target, fragment = resolve(path, raw)
                if target in stages.values():
                    row_destinations.add(target.stem)
                elif target == router and fragment in OUTCOMES:
                    row_destinations.add(fragment)
            require(row_destinations, f"{path.name}: routing row has no stage or terminal destination: {row}")
            destinations.update(row_destinations)
        routes[stage] = destinations
    for stage, inputs in sorted(consumed.items()):
        unknown = inputs - produced - {"figma-first", "runtime-first", "code-only", "maintenance-only"}
        require(not unknown, f"{stage}.md: undefined input artifact(s): {', '.join(sorted(unknown))}")
    require(set(stages) <= reachable(entries, routes), "Unreachable stage(s) from the router")
    reverse = defaultdict(set)
    for source, destinations in routes.items():
        for destination in destinations:
            reverse[destination].add(source)
    require(set(stages) <= reachable({"complete"}, reverse), "Stage(s) have no path to completion")
    return len(stages), len(policies), len(produced), links


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--installed", action="store_true", help="Require an installation receipt and check its integrity")
    args = parser.parse_args()
    workflow = Path(__file__).resolve().parents[1]
    try:
        stages, policies, artifacts, links = check_structure(workflow)
        receipt = workflow.parent / RECEIPT
        if args.installed or receipt.exists() or receipt.is_symlink():
            check_installation(workflow)
    except (OSError, ValueError) as error:
        parser.exit(1, f"Workflow validation failed: {error}\n")
    print(f"Workflow {version(workflow)}: {stages} stages, {policies} policies, {artifacts} artifact types, {links} links checked.")


if __name__ == "__main__":
    main()
