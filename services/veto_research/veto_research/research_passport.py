"""Canonical native research manifest, not independent source authentication."""
import hashlib
import json

SECTIONS = ("market", "challenge", "macro", "memory")
STATES = frozenset(("OBSERVED", "HISTORICAL_STALE", "UNAVAILABLE",
                    "NO_VERIFIED_OBSERVATION", "NO_MEMORY", "NO_MACRO_CONTEXT",
                    "NO_CURRENT_MACRO_CONTEXT", "NOT_CONFIGURED", "NO_WATCHES", "NO_MICROSTRUCTURE"))


def _check_mapping_keys(value):
    # JSON silently coerces non-string keys, which can alias distinct evidence.
    if isinstance(value, dict):
        if any(not isinstance(key, str) for key in value):
            raise ValueError("non-string research evidence key")
        for item in value.values():
            _check_mapping_keys(item)
    elif isinstance(value, (list, tuple)):
        for item in value:
            _check_mapping_keys(item)


def _canonical(value):
    try:
        _check_mapping_keys(value)
        return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    except (TypeError, RecursionError, UnicodeError) as exc:
        raise ValueError("invalid research JSON") from exc


def build_manifest(evidence, scope, cutoff):
    if (type(cutoff) is not int or not 10**12 <= cutoff <= 4102444800000
            or not isinstance(scope, dict) or scope.get("symbol") not in ("BTCUSDT", "ETHUSDT", "SOLUSDT")
            or scope.get("interval") != "1h" or scope.get("locale") not in ("ru", "en")
            or not isinstance(evidence, list) or len(evidence) != len(SECTIONS)):
        raise ValueError("invalid research plan or cutoff")
    sections = []
    for name, row in zip(SECTIONS, evidence):
        if (not isinstance(row, dict) or set(row) != {"tool", "payload"} or row["tool"] != name
                or not isinstance(row["payload"], dict) or not isinstance(row["payload"].get("state"), str)
                or row["payload"]["state"] not in STATES):
            raise ValueError("invalid research evidence inventory")
        sections.append({"tool": name, "state": row["payload"]["state"]})
    observed = sum(row["state"] == "OBSERVED" for row in sections)
    historical = sum(row["state"] == "HISTORICAL_STALE" for row in sections)
    fingerprint = hashlib.sha256(_canonical({"protocol": "deep-research-v1", "scope": scope,
                                            "as_of_ms": cutoff, "evidence": evidence})).hexdigest()
    return {"version": "deep-research-v1", "symbol": scope["symbol"], "interval": scope["interval"],
            "locale": scope["locale"], "as_of_ms": cutoff, "evidence_fingerprint": fingerprint,
            "status": "COMPLETE_SECTION_COVERAGE" if observed == len(sections) else "PARTIAL_OR_UNAVAILABLE",
            "sections": sections, "observed": observed, "historical": historical,
            "unavailable": len(sections) - observed - historical}


def verify_manifest(manifest, evidence, scope, cutoff):
    """Recompute from the reconciled server evidence; return only canonical fields."""
    expected = build_manifest(evidence, scope, cutoff)
    if not isinstance(manifest, dict) or _canonical(manifest) != _canonical(expected):
        raise ValueError("research manifest mismatch")
    return expected


def verify_report(manifest, evidence, answer):
    """Verify the public Native report's evidence binding, not its prose or source authenticity."""
    if not isinstance(manifest, dict) or not isinstance(answer, str):
        raise ValueError("invalid research report")
    # The public producer uses exactly these scope fields, including mode.
    scope = {key: manifest.get(key) for key in ("symbol", "interval", "locale")}
    scope["mode"] = "research"
    expected = verify_manifest(manifest, evidence, scope, manifest.get("as_of_ms"))
    if any(row["payload"]["state"] not in ("OBSERVED", "HISTORICAL_STALE")
           and set(row["payload"]) != {"state"} for row in evidence):
        raise ValueError("invalid unavailable report evidence")
    label = "Report evidence fingerprint: " if scope["locale"] == "en" else "Отпечаток данных отчёта: "
    marker = label + expected["evidence_fingerprint"] + " · " + expected["status"]
    if marker not in answer.splitlines():
        raise ValueError("research report marker mismatch")
    return expected


def verify_export(document):
    """Offline consistency check for a parsed Web v1 export; no signature or source proof."""
    if (not isinstance(document, dict) or set(document) != {
            "version", "research", "answer", "evidence", "decision",
            "quality_claim", "grants_execution_authority"}
            or document["version"] != "veto-deep-research-export-v1"
            or document["decision"] != "WAIT"
            or document["quality_claim"] != "NOT_ESTABLISHED"
            or document["grants_execution_authority"] is not False):
        raise ValueError("invalid research export")
    return verify_report(document["research"], document["evidence"], document["answer"])
