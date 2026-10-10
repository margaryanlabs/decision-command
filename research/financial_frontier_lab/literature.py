"""Crossref public bibliographic discovery; metadata is NOT paper verification.

One explicit read-only Crossref search; no paid model, dynamic host, automatic
citation acceptance, full-text access, or claim of exhaustive prior-art review.
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import urllib.parse
import urllib.request

from .engine import digest

CROSSREF_API = "https://api.crossref.org/works"
VERSION = "financial-frontier-literature-candidates-v0.4"


def _extract_work(item: dict) -> dict | None:
    if not isinstance(item, dict):
        return None
    doi = item.get("DOI")
    title = item.get("title")
    if (not isinstance(doi, str) or not doi.lower().startswith("10.") or
            not isinstance(title, list) or not title or not isinstance(title[0], str)):
        return None
    if len(doi) > 240 or not doi or len(title[0]) > 1000:
        return None
    author_names = []
    for author in item.get("author", [])[:8]:
        if isinstance(author, dict):
            name = " ".join(str(author.get(key, "")).strip() for key in ("given", "family")).strip()
            if name:
                author_names.append(name[:160])
    candidate = {
        "doi": doi.lower(), "title": title[0],
        "publication_type": str(item.get("type", "unknown"))[:90],
        "container_title": (item.get("container-title") or [""])[0][:200],
        "authors": author_names,
        "published_year": None,
        "url": "https://doi.org/" + urllib.parse.quote(doi, safe="/"),
        "source": "CROSSREF_BIBLIOGRAPHIC_METADATA",
        "full_text_read": False,
        "novelty_verified": False,
        "scientific_evidence_status": "CANDIDATE_REFERENCE_NOT_YET_EVALUATED",
    }
    for key in ("published", "issued", "created"):
        parts = item.get(key, {})
        if isinstance(parts, dict) and parts.get("date-parts"):
            maybe = parts["date-parts"][0]
            if isinstance(maybe, list) and maybe and isinstance(maybe[0], int):
                candidate["published_year"] = maybe[0]
                break
    candidate["metadata_sha256"] = digest(candidate)
    return candidate


def search_literature(query: str, *, rows: int = 5, opener=None) -> dict:
    """Return transparent candidate metadata. Never claim full-paper review."""
    if not isinstance(query, str) or not 8 <= len(query.strip()) <= 160 or any(ord(ch) < 32 for ch in query):
        raise ValueError("Literature query must be 8..160 printable characters")
    if type(rows) is not int or not 1 <= rows <= 5:
        raise ValueError("Literature budget is 1..5 records")
    params = urllib.parse.urlencode({
        "query.bibliographic": query.strip(), "rows": str(rows),
        "select": "DOI,title,author,published,issued,created,type,container-title",
    })
    req = urllib.request.Request(CROSSREF_API + "?" + params,
        headers={"User-Agent": "MargaryanLabs-FinancialFrontier/0.4 (research; bibliographic only)",
                 "Accept": "application/json"}, method="GET")
    with (opener or urllib.request.urlopen)(req, timeout=20) as response:
        message = json.loads(response.read(250_000))
    candidates = message.get("message", {}).get("items")
    if not isinstance(candidates, list):
        raise ValueError("Invalid Crossref response")
    seen = set()
    verified = []
    for item in candidates[:rows]:
        candidate = _extract_work(item)
        if candidate is not None and candidate["doi"] not in seen:
            verified.append(candidate)
            seen.add(candidate["doi"])
    result = {
        "version": VERSION, "query": query.strip(),
        "searched_at_utc": datetime.now(timezone.utc).isoformat(),
        "requested_records": rows, "returned_candidates": verified,
        "source": CROSSREF_API, "source_authority": "CROSSREF_REGISTRATION_METADATA_ONLY",
        "literature_exhaustive": False, "full_text_examined": False,
        "novelty_verified": False, "paid_llm_calls": 0, "trading_authority": False,
    }
    result["sha256"] = digest(result)
    return result


def save_literature(home: Path, result: dict) -> Path:
    folder = home / "literature"
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / (result["sha256"] + ".json")
    if target.exists():
        if json.loads(target.read_text(encoding="utf-8")) != result:
            raise ValueError("Existing bibliographic record conflict")
        return target
    target.write_text(json.dumps(result, ensure_ascii=False, sort_keys=True, indent=2) + "\n",
                      encoding="utf-8")
    return target
