"""Registry completeness audit; recorded statuses are not release authorization."""
import re
from collections import Counter

REQUIREMENT_STATES = {"PARTIAL", "IMPLEMENTED", "RESEARCH ONLY", "NOT RUN", "BLOCKED", "VERIFIED"}
ACCEPTANCE_STATES = {"PARTIAL", "NOT RUN", "BLOCKED", "VERIFIED"}


def audit_registry(markdown):
    if not isinstance(markdown, str):
        raise ValueError("registry text required")
    requirements, acceptance = {}, {}
    matrix = False
    matrix_seen = False
    for line in markdown.splitlines():
        if line == "## Acceptance matrix from the master plan":
            if matrix_seen:
                raise ValueError("duplicate acceptance matrix")
            matrix = matrix_seen = True
            continue
        if matrix and line.startswith("## "):
            matrix = False
            continue
        match = re.match(r"^\|\s*(AI-NATIVE-\d{3}|\d+)\s*\|", line)
        if not match:
            continue
        key = match.group(1)
        if not matrix and not key.startswith("AI-NATIVE-"):
            continue
        if matrix_seen and key.startswith("AI-NATIVE-"):
            raise ValueError("misplaced requirement")
        fields = [part.strip() for part in line.strip().strip("|").split("|")]
        target, states, size = (acceptance, ACCEPTANCE_STATES, 60) if matrix else (requirements, REQUIREMENT_STATES, 80)
        ident = int(key if matrix else key.removeprefix("AI-NATIVE-"))
        if len(fields) < 3 or not fields[1] or fields[2] not in states or not 1 <= ident <= size or ident in target:
            raise ValueError("invalid or duplicate registry row: " + key)
        target[ident] = fields[2]
    if set(requirements) != set(range(1, 81)) or set(acceptance) != set(range(1, 61)):
        raise ValueError("incomplete registry or acceptance matrix")
    return {"requirements": dict(sorted(Counter(requirements.values()).items())),
            "acceptance": dict(sorted(Counter(acceptance.values()).items())),
            "open_requirement_ids": [f"AI-NATIVE-{i:03d}" for i, state in sorted(requirements.items()) if state != "VERIFIED"],
            "open_acceptance_ids": [i for i, state in sorted(acceptance.items()) if state != "VERIFIED"],
            "all_recorded_verified": all(s == "VERIFIED" for s in (*requirements.values(), *acceptance.values())),
            "release_authorized": False,
            "classification": "REGISTRY_STATUS_AUDIT_NOT_RUNTIME_ACCEPTANCE"}


if __name__ == "__main__":
    import argparse
    import json
    from pathlib import Path

    parser = argparse.ArgumentParser(description="Audit recorded Native Intelligence completion statuses")
    parser.add_argument("registry", type=Path)
    args = parser.parse_args()
    print(json.dumps(audit_registry(args.registry.read_text(encoding="utf-8")), indent=2))
