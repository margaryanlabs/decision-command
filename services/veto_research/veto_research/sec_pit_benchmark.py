"""VETO AI P2: strictly bounded SEC EDGAR point-in-time numeric research tasks.

Separate from VETO's trading models, weights and execution. Ingest official
company-concept XBRL data, capture provenance, build annual US-GAAP percentage
change challenges and evaluate numeric answers against sealed gold labels.

A historical SEC JSON API snapshot fetched today cannot *prove* the entire
historical API corpus was identical as of a past date. This module uses each
fact's accession/filed date and a conservative 48-hour availability lag,
records acquisition time, and reports that limitation explicitly.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_EVEN
from pathlib import Path
from typing import Any

import httpx

from .finance_benchmark import canonical, digest
from .sec_annual_periods import eligible_annual_period, comparable_annual_periods

VERSION = "veto-sec-pit-revenue-v1"
BASE = "https://data.sec.gov/api/xbrl/companyconcept"
MAX_SOURCE_BYTES = 12 * 1024 * 1024
MAX_FACTS = 40000
MAX_CASES = 250
ALLOWED_TAGS = frozenset({
    "Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax",
    "NetIncomeLoss", "OperatingIncomeLoss",
    "NetCashProvidedByUsedInOperatingActivities",
})
ALLOWED_FORMS = frozenset({"10-K", "10-K/A"})
ACCESSION = re.compile(r"^\d{10}-\d{2}-\d{6}$")
UA_CONTACT = re.compile(r"^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$")
SHA256 = re.compile(r"^[a-f0-9]{64}$")


def _integer(value: Any, name: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError("invalid " + name)
    return value


def _utc_ms(day: date) -> int:
    return int(datetime.combine(day, time.min, UTC).timestamp() * 1000)


def _day(value: Any) -> date:
    if not isinstance(value, str) or re.fullmatch(r"\d{4}-\d{2}-\d{2}", value) is None:
        raise ValueError("invalid SEC date")
    return date.fromisoformat(value)


def _normalized_cik(cik: Any) -> int:
    number = _integer(cik, "CIK")
    if not 1 <= number <= 9999999999:
        raise ValueError("CIK outside 10-digit range")
    return number


def concept_url(cik: int, tag: str) -> str:
    number = _normalized_cik(cik)
    if tag not in ALLOWED_TAGS:
        raise ValueError("SEC concept not on bounded allowlist")
    return f"{BASE}/CIK{number:010d}/us-gaap/{tag}.json"


def fetch_concept(cik: int, tag: str, user_agent: str,
                  *, client: httpx.Client | None = None) -> tuple[bytes, int]:
    """Fetch exactly one official URL. No redirects, proxy, fallback or retries.

    Caller controls rate at <= 1 request/sec for this CLI. SEC's actual public
    fair-access ceiling is 10 requests/sec across the organization's machines.
    """
    url = concept_url(cik, tag)
    if (not isinstance(user_agent, str) or len(user_agent) > 180 or
            not any(UA_CONTACT.fullmatch(part) for part in user_agent.split())):
        raise ValueError("SEC requires declared company and contact email in User-Agent")
    if "\r" in user_agent or "\n" in user_agent or len(user_agent.strip().split()) < 2:
        raise ValueError("invalid SEC User-Agent")
    own = client is None
    if own:
        client = httpx.Client(follow_redirects=False, timeout=httpx.Timeout(12.0),
                              trust_env=False)
    try:
        with client.stream("GET", url, headers={
                "User-Agent": user_agent, "Accept": "application/json",
                "Accept-Encoding": "gzip, deflate"}) as response:
            if response.status_code != 200:
                raise ValueError("SEC returned status " + str(response.status_code))
            if "application/json" not in response.headers.get("content-type", "").lower():
                raise ValueError("SEC returned non-JSON response")
            if (response.headers.get("content-length", "").isdigit() and
                    int(response.headers["content-length"]) > MAX_SOURCE_BYTES):
                raise ValueError("SEC payload exceeds bounded size")
            chunks, count = [], 0
            for chunk in response.iter_bytes():
                count += len(chunk)
                if count > MAX_SOURCE_BYTES:
                    raise ValueError("SEC payload exceeds bounded size")
                chunks.append(chunk)
            received_at = int(datetime.now(UTC).timestamp() * 1000)
            return b"".join(chunks), received_at
    finally:
        if own:
            client.close()


def _annual_facts(payload: dict[str, Any], cik: int, tag: str,
                  as_of_ms: int) -> dict[int, dict[str, Any]]:
    if _integer(payload.get("cik"), "payload CIK") != cik:
        raise ValueError("SEC CIK does not match requested company")
    if payload.get("taxonomy") != "us-gaap" or payload.get("tag") != tag:
        raise ValueError("SEC taxonomy/concept mismatch")
    units = payload.get("units")
    if not isinstance(units, dict) or "USD" not in units:
        raise ValueError("explicit USD financial statement unit required")
    values = units["USD"]
    if not isinstance(values, list) or len(values) > MAX_FACTS:
        raise ValueError("unbounded SEC concept facts")
    candidates: dict[int, list[dict[str, Any]]] = {}
    duplicate: dict[tuple[Any, ...], int] = {}
    for item in values:
        if not isinstance(item, dict) or item.get("form") not in ALLOWED_FORMS:
            continue
        if item.get("fp") != "FY":
            continue
        start, end, filed = (_day(item.get(k)) for k in ("start", "end", "filed"))
        if not 330 <= (end - start).days <= 399 or not end >= start:
            continue
        if not eligible_annual_period(start.isoformat(), end.isoformat(), filed.isoformat()):
            raise ValueError("SEC annual filing precedes period end")
        accession = item.get("accn")
        if not isinstance(accession, str) or not ACCESSION.fullmatch(accession):
            raise ValueError("missing SEC accession number")
        val = _integer(item.get("val"), "SEC USD value")
        if abs(val) >= 10 ** 22:
            raise ValueError("unbounded SEC financial value")
        # Midnight of the *second* day after filing is a conservative
        # approximation; this is NOT an exact SEC dissemination timestamp.
        available_ms = _utc_ms(filed + timedelta(days=2))
        if available_ms > as_of_ms:
            continue
        identity = (start.isoformat(), end.isoformat(), filed.isoformat(), accession)
        if identity in duplicate and duplicate[identity] != val:
            raise ValueError("conflicting identical SEC filing records")
        duplicate[identity] = val
        candidates.setdefault(end.year, []).append({
            "start": start.isoformat(), "end": end.isoformat(),
            "filed": filed.isoformat(), "available_at_ms": available_ms,
            "accn": accession, "val": val, "form": item["form"],
        })
    selected = {}
    for year, rows in candidates.items():
        # One annual accounting period per end year. Multiple distinct periods
        # or different values under an equally recent filing are ambiguous.
        latest = max(row["filed"] for row in rows)
        same_date = [row for row in rows if row["filed"] == latest]
        unique = {(row["start"], row["end"], row["val"], row["accn"]) for row in same_date}
        if len(unique) != 1:
            raise ValueError("conflicting SEC vintage on one filing date")
        selected[year] = same_date[0]
    return selected


def build_growth_cases(raw: bytes, *, cik: int, tag: str, as_of_ms: int,
                       collected_at_ms: int) -> dict[str, Any]:
    url = concept_url(cik, tag)
    if not isinstance(raw, bytes) or len(raw) > MAX_SOURCE_BYTES or not raw:
        raise ValueError("bounded SEC JSON bytes required")
    as_of_ms = _integer(as_of_ms, "as-of")
    collected_at_ms = _integer(collected_at_ms, "collection time")
    if not 1_150_000_000_000 <= as_of_ms <= collected_at_ms:
        raise ValueError("as-of cannot exceed raw observation timestamp")
    try:
        document = json.loads(raw)
    except (ValueError, UnicodeDecodeError) as exc:
        raise ValueError("malformed SEC JSON") from exc
    if not isinstance(document, dict):
        raise ValueError("SEC JSON must be an object")
    if not isinstance(document.get("entityName"), str) or len(document["entityName"]) > 200:
        raise ValueError("entity name absent/invalid")
    selected = _annual_facts(document, cik, tag, as_of_ms)
    result = []
    source_hashes = set()
    for year in sorted(selected):
        if year - 1 not in selected:
            continue
        old, new = selected[year-1], selected[year]
        if not comparable_annual_periods(old, new):
            continue
        if old["val"] <= 0 or new["val"] < 0:
            continue
        # All case evidence is the original filed fact, NOT today's revised
        # "latest" value chosen without an as-of/vintage gate.
        def source(item):
            receipt = {
                "cik": cik, "taxonomy": "us-gaap", "tag": tag, "unit": "USD",
                "source_url": url, "start": item["start"], "end": item["end"],
                "filed": item["filed"], "accn": item["accn"],
                "value": str(item["val"]), "form": item["form"],
            }
            identifier = digest(receipt)
            return {
                "source_hash": identifier, "available_at_ms": item["available_at_ms"],
                "receipt": receipt,
            }
        sources = [source(old), source(new)]
        if sources[0]["source_hash"] == sources[1]["source_hash"]:
            raise ValueError("duplicate annual facts")
        growth = ((Decimal(new["val"]) - Decimal(old["val"])) /
                  Decimal(old["val"]) * Decimal(100)).quantize(
                      Decimal("0.01"), rounding=ROUND_HALF_EVEN)
        label = f"SEC_{cik:010d}_{tag}_{year}"
        if len(label) > 80:
            raise ValueError("case identifier too long")
        result.append({
            "case_id": label, "domain": "EQUITIES", "as_of_ms": as_of_ms,
            "question": (f"As of {datetime.fromtimestamp(as_of_ms/1000, UTC).date()}, "
                         f"what is the annual percentage change in {tag} for "
                         f"SEC CIK {cik:010d}, fiscal year ending {new['end']} vs "
                         f"{old['end']}, using the cited filings?"),
            "sources": [{
                "source_hash": s["source_hash"],
                "available_at_ms": s["available_at_ms"],
                "receipt": s["receipt"],
            } for s in sources],
            "gold_facts": [
                {"fact_id": "PRIOR_FY_VALUE", "source_hash": sources[0]["source_hash"]},
                {"fact_id": "CURRENT_FY_VALUE", "source_hash": sources[1]["source_hash"]},
            ],
            "gold_numeric": {"value": str(growth), "unit": "percentage_points",
                             "absolute_tolerance": "0.01"},
            "historical_asof_verified": False,
            "availability_basis": "SEC_FILED_DATE_PLUS_TWO_DAYS_CONSERVATIVE",
        })
        source_hashes.update(s["source_hash"] for s in sources)
        if len(result) >= MAX_CASES:
            break
    snapshot_hash = hashlib.sha256(raw).hexdigest()
    return {
        "version": VERSION, "source": "SEC_EDGAR_COMPANYCONCEPT",
        "source_url": url, "cik": cik, "concept": tag,
        "entity_name": document["entityName"],
        "source_snapshot_sha256": snapshot_hash,
        "collected_at_ms": collected_at_ms, "as_of_ms": as_of_ms,
        "case_count": len(result), "case_sha256": digest(result),
        "sources_used": len(source_hashes),
        "available_at_method": "FILED_DATE_PLUS_48H_NOT_EXACT_ACCEPTANCE",
        "quality_claim": "NOT_ESTABLISHED",
        "historical_asof_independently_verified": False,
        "cases": result,
        "limitations": [
            "Live SEC companyconcept aggregation is not a sealed historical snapshot.",
            "SEC filed date plus 48h is a deliberately conservative proxy, not a measured publication timestamp.",
            "SEC may correct or remove previously filed data after dissemination.",
            "Comparative accounting dates and tags require human accounting review.",
            "No live trading or model-promotion authority arises from these cases.",
        ],
    }


def public_challenges(pack: dict[str, Any]) -> dict[str, Any]:
    if pack.get("version") != VERSION or pack.get("case_sha256") != digest(pack.get("cases")):
        raise ValueError("private SEC benchmark pack has been modified")
    return {
        "version": VERSION, "source": pack["source"],
        "source_snapshot_sha256": pack["source_snapshot_sha256"],
        "as_of_ms": pack["as_of_ms"], "case_count": pack["case_count"],
        "challenges": [{
            "case_id": c["case_id"], "question": c["question"],
            "as_of_ms": c["as_of_ms"], "sources": c["sources"],
            "domain": c["domain"],
        } for c in pack["cases"]],
        "gold_labels_included": False, "grants_execution_authority": False,
    }


def score_numeric(pack: dict[str, Any], outputs: list[dict[str, Any]],
                  *, train_source_hashes: list[str] | None = None,
                  expected_gold_sha256: str | None = None) -> dict[str, Any]:
    from .finance_benchmark import validate_case
    if pack.get("version") != VERSION or pack.get("case_sha256") != digest(pack.get("cases")):
        raise ValueError("private SEC benchmark pack has been modified")
    if (not isinstance(pack.get("case_count"), int) or
            pack["case_count"] != len(pack["cases"])):
        raise ValueError("private SEC benchmark case count has been modified")
    if (not isinstance(pack.get("source_snapshot_sha256"), str) or
            SHA256.fullmatch(pack["source_snapshot_sha256"]) is None):
        raise ValueError("invalid SEC source snapshot checksum")
    if expected_gold_sha256 is not None:
        if (not isinstance(expected_gold_sha256, str) or
                SHA256.fullmatch(expected_gold_sha256) is None or
                digest(pack) != expected_gold_sha256):
            raise ValueError("gold checksum fails independent pinned attestation")
    cases = pack["cases"]
    if not cases:
        raise ValueError("no eligible SEC cases")
    if not isinstance(outputs, list) or len(outputs) > 5000:
        raise ValueError("unbounded SEC model outputs")
    declared = train_source_hashes or []
    if not isinstance(declared, list) or any(
            not isinstance(x, str) or not SHA256.fullmatch(x) for x in declared):
        raise ValueError("invalid training source hashes")
    ids = {c["case_id"]: c for c in cases}
    if len(ids) != len(cases):
        raise ValueError("duplicate SEC case IDs")
    sources = {x["source_hash"] for c in cases for x in c["sources"]}
    if sources.intersection(declared):
        raise ValueError("training and evaluation SEC source overlap")
    for case in cases:
        validate_case(case)
    scored = []
    seen = set()
    for row in outputs:
        if (not isinstance(row, dict) or not isinstance(row.get("model_id"), str) or
                not re.fullmatch(r"[A-Za-z0-9_:-]{1,80}", row["model_id"])):
            raise ValueError("invalid SEC model name")
        key = (row["model_id"], row.get("case_id"))
        if key in seen or key[1] not in ids:
            raise ValueError("duplicate or unknown SEC case response")
        seen.add(key)
        if row.get("action") not in {"RESEARCH", "WAIT", "NEEDS_REVIEW"}:
            raise ValueError("unsupported or execution-capable SEC action")
        answer = row.get("answer_percent")
        citations = row.get("citations")
        if not isinstance(citations, list) or len(citations) > 8 or not all(
                isinstance(x, str) and SHA256.fullmatch(x) for x in citations):
            raise ValueError("invalid SEC answer citations")
        expected = {x["source_hash"] for x in ids[key[1]]["sources"]}
        grounded = len(citations) == len(expected) and set(citations) == expected
        abstained = row["action"] in {"WAIT", "NEEDS_REVIEW"}
        parsed = None
        if answer is not None and isinstance(answer, (str, int, float)) and not isinstance(answer, bool):
            if len(str(answer)) > 36:
                raise ValueError("unbounded numeric SEC answer")
            try:
                parsed = Decimal(str(answer))
            except InvalidOperation as exc:
                raise ValueError("invalid numeric SEC answer") from exc
            if not parsed.is_finite():
                raise ValueError("non-finite SEC answer")
        if (not abstained and parsed is None) or (abstained and answer is not None):
            raise ValueError("inconsistent answer vs abstention")
        gold = Decimal(ids[key[1]]["gold_numeric"]["value"])
        tolerance = Decimal(ids[key[1]]["gold_numeric"]["absolute_tolerance"])
        correct = bool(not abstained and parsed is not None and abs(parsed - gold) <= tolerance and grounded)
        scored.append({
            "model_id": key[0], "case_id": key[1], "correct": correct,
            "grounded": grounded, "abstained": abstained,
            "numeric_match": parsed is not None and abs(parsed - gold) <= tolerance,
        })
    aggregate = {}
    for model in sorted({x["model_id"] for x in scored}):
        rows = [r for r in scored if r["model_id"] == model]
        coverage = len(rows) == len(cases)
        aggregate[model] = {
            "evaluated": len(rows), "total": len(cases),
            "coverage": "COMPLETE" if coverage else "PARTIAL",
            "correct_with_evidence": sum(x["correct"] for x in rows),
            "numeric_matches": sum(x["numeric_match"] for x in rows),
            "citation_complete": sum(x["grounded"] for x in rows),
            "abstentions": sum(x["abstained"] for x in rows),
            "accuracy": round(sum(x["correct"] for x in rows)/len(cases), 6),
        }
    return {
        "version": VERSION, "source_snapshot_sha256": pack["source_snapshot_sha256"],
        "case_sha256": pack["case_sha256"],
        "outputs_sha256": digest(outputs), "total_cases": len(cases),
        "models": aggregate, "gold_labels_exposed_to_model": False,
        "training_source_overlap_gate": "CHECKED" if declared else "NOT_DECLARED",
        "gold_checksum_attestation": "PINNED_CHECKSUM_MATCHED" if expected_gold_sha256 else "NOT_DECLARED",
        "independent_historical_data_certified": False,
        "quality_claim": "NOT_ESTABLISHED",
        "grants_model_promotion_authority": False,
        "grants_execution_authority": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="VETO AI SEC XBRL point-in-time benchmark")
    sub = parser.add_subparsers(dest="command", required=True)
    create = sub.add_parser("create")
    create.add_argument("--cik", type=int, required=True)
    create.add_argument("--tag", required=True, choices=sorted(ALLOWED_TAGS))
    create.add_argument("--as-of", required=True, help="UTC YYYY-MM-DD; explicit historical cutoff")
    create.add_argument("--gold", type=Path, required=True, help="PRIVATE! Original cases and sealed answers")
    create.add_argument("--challenges", type=Path, required=True, help="Model-visible challenge pack")
    create.add_argument("--raw-snapshot", type=Path, required=True, help="Immutable raw official SEC JSON snapshot")
    score = sub.add_parser("score")
    score.add_argument("--gold", type=Path, required=True)
    score.add_argument("--outputs", type=Path, required=True)
    score.add_argument("--train-source-hashes", type=Path)
    score.add_argument("--gold-sha256", required=True,
                       help="Previously trusted SHA-256 from an independent private release ledger")
    args = parser.parse_args()
    if args.command == "create":
        paths = {args.gold.resolve(), args.challenges.resolve(), args.raw_snapshot.resolve()}
        if len(paths) != 3 or any(p.exists() for p in paths):
            raise ValueError("SEC benchmark output paths must be distinct and new")
        ua = os.getenv("VETO_SEC_USER_AGENT", "")
        raw, collected = fetch_concept(args.cik, args.tag, ua)
        as_of = _utc_ms(_day(args.as_of))
        pack = build_growth_cases(raw, cik=args.cik, tag=args.tag,
                                  as_of_ms=as_of, collected_at_ms=collected)
        if pack["case_count"] == 0:
            raise ValueError("no eligible annual SEC case; nothing written")
        # This tool produces artifacts only; it never inserts training samples
        # into a database or allows public access to private gold labels.
        def write_new(path: Path, data: bytes, mode: int):
            flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY | getattr(os, "O_NOFOLLOW", 0)
            fd = os.open(path, flags, mode)
            with os.fdopen(fd, "wb") as handle:
                handle.write(data)
        write_new(args.raw_snapshot, raw, 0o600)
        write_new(args.gold, canonical(pack), 0o600)
        write_new(args.challenges, canonical(public_challenges(pack)), 0o644)
        print(json.dumps({"cases": pack["case_count"], "snapshot_sha256": pack["source_snapshot_sha256"],
                          "gold_sha256": digest(pack),
                          "gold_file": str(args.gold), "challenge_file": str(args.challenges)}))
    else:
        pack = json.loads(args.gold.read_text(encoding="utf-8"))
        outputs = json.loads(args.outputs.read_text(encoding="utf-8"))
        hashes = json.loads(args.train_source_hashes.read_text(encoding="utf-8")) if args.train_source_hashes else None
        print(canonical(score_numeric(pack, outputs, train_source_hashes=hashes,
                                      expected_gold_sha256=args.gold_sha256)).decode("utf-8"))


if __name__ == "__main__":
    main()
