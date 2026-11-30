"""Read-only QA proof of two consecutive persisted worker observations."""
import re

STEP = 3600000
SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")


def require(condition, code):
    if not condition:
        raise ValueError(code)


def verify_pair(rows, symbol, revision, cutoff, verify, compare):
    require(symbol in SYMBOLS and re.fullmatch(r"[a-f0-9]{40}", revision), "SCOPE_OR_REVISION")
    require(len(rows) == 2, "TWO_ROWS_REQUIRED")
    first, second = rows
    for row in rows:
        require(row["symbol"] == symbol and row["source_commit"] == revision, "ROW_REVISION_OR_SCOPE")
        require(type(row["observed_ms"]) is int and row["observed_ms"] % STEP == 0
                and type(row["available_ms"]) is int and row["observed_ms"] <= row["available_ms"] <= cutoff,
                "ROW_CHRONOLOGY")
        require(all(isinstance(row[k], str) and re.fullmatch(r"[a-f0-9]{64}", row[k])
                    for k in ("evidence_id", "artifact_id", "raw_sha256")), "ROW_RECEIPT")
    require(second["observed_ms"] - first["observed_ms"] == STEP
            and first["available_ms"] < second["observed_ms"]
            and 0 <= cutoff - second["observed_ms"] < 2 * STEP, "SEQUENCE_OR_FRESHNESS")
    require(all(first[k] != second[k] for k in ("evidence_id", "artifact_id", "raw_sha256")), "REUSED_RECEIPT")
    a, b = [verify(row, symbol, cutoff) for row in rows]
    for observation, row in zip((a, b), rows):
        require(observation["artifact_id"] == row["artifact_id"]
                and observation["available_ms"] == row["available_ms"]
                and observation["brief"]["evidence"]["id"] == row["evidence_id"], "VERIFIED_ROW_MISMATCH")
    compare(a["brief"], b["brief"], first["available_ms"])
    return {"first_ms": first["observed_ms"], "second_ms": second["observed_ms"],
            "first_evidence_id": first["evidence_id"], "second_evidence_id": second["evidence_id"]}


def compare_memory(previous, current, previous_available):
    from veto_research import financial_memory, market_brief
    expected = financial_memory.advance(current, previous, previous_available_ms=previous_available)
    evolution = market_brief.compare(current, previous, previous_available_ms=previous_available)
    require(current.get("financial_memory") == expected and current.get("evolution") == evolution
            and expected["previous_memory_evidence_id"] == previous["evidence"]["id"]
            and expected["missing_hourly_observations"] == 0, "MEMORY_OR_EVOLUTION_MISMATCH")



def verify_chain(rows, symbol, revisions, cutoff, verify, compare, bootstrap):
    """Replay an explicitly pinned, bounded history, including approved revision transitions.

    A historical cutoff is never a claim about current market freshness.
    Verify each artifact exactly once and compare every adjacent pair.
    """
    require(symbol in SYMBOLS and type(cutoff) is int, "CHAIN_SCOPE")
    require(isinstance(revisions, dict) and 2 <= len(revisions) <= 25, "CHAIN_BOUND")
    hours = sorted(revisions)
    require(all(type(h) is int and h % STEP == 0 for h in hours)
            and all(b-a == STEP for a,b in zip(hours,hours[1:])), "CHAIN_WINDOW")
    require(all(isinstance(v,str) and re.fullmatch(r"[a-f0-9]{40}",v)
                for v in revisions.values()), "CHAIN_REVISION")
    require(len(rows) == len(hours) and 0 <= cutoff-hours[-1] < 2*STEP, "CHAIN_COVERAGE")
    seen = {k:set() for k in ("artifact_id","evidence_id","raw_sha256")}
    previous = None
    result = []
    for row,hour in zip(rows,hours):
        require(row["symbol"] == symbol and row["observed_ms"] == hour
                and row["source_commit"] == revisions[hour], "CHAIN_INDEX")
        available = row["available_ms"]
        require(type(available) is int and hour <= available < hour+STEP
                and available <= cutoff, "CHAIN_PUBLICATION")
        for key, identities in seen.items():
            identity = row[key]
            require(isinstance(identity,str) and re.fullmatch(r"[a-f0-9]{64}",identity)
                    and identity not in identities, "CHAIN_REUSED_OR_INVALID_RECEIPT")
            identities.add(identity)
        verified = verify(row,symbol,cutoff)
        brief = verified["brief"]
        require(verified["artifact_id"] == row["artifact_id"]
                and verified["available_ms"] == available
                and brief["evidence"]["id"] == row["evidence_id"], "CHAIN_VERIFIED_ROW")
        if previous is None:
            bootstrap(brief)
        else:
            compare(previous["brief"],brief,previous["available_ms"])
        previous = verified
        result.append({"observed_ms":hour,"available_ms":available,
                       "source_commit":revisions[hour],"evidence_id":row["evidence_id"],
                       "artifact_id":row["artifact_id"],"raw_sha256":row["raw_sha256"]})
    return result


def verify_bootstrap(brief):
    from veto_research import financial_memory, market_brief
    require(brief.get("financial_memory") == financial_memory.advance(brief,None)
            and brief.get("evolution") == market_brief.compare(brief,None),
            "CHAIN_BOOTSTRAP_MISMATCH")


def main():
    import json
    import os
    import subprocess
    from pathlib import Path
    from veto_research import db, contextual_agent, market_brief
    from veto_research.objects import configured_objects
    require(os.getenv("VETO_AI_DB_QA_APPROVED") == "true", "EXPLICIT_QA_APPROVAL_REQUIRED")
    revision = os.environ["VETO_AI_RUNTIME_QA_REVISION"]
    root = Path(__file__).resolve().parents[2]
    require(subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip() == revision
            and not subprocess.check_output(["git", "status", "--porcelain", "--untracked-files=no"], cwd=root, text=True).strip(), "CHECKOUT_MISMATCH")
    cutoff = market_brief.now_ms()
    indexed = {}
    with db.session() as conn:
        conn.execute("set transaction read only")
        identity = conn.execute("""select current_database() as db,current_user as login,
            pg_has_role(current_user,'veto_research_worker','USAGE') as member,
            rolsuper or rolcreatedb or rolcreaterole or rolbypassrls as privileged
            from pg_roles where rolname=current_user""").fetchone()
        require(identity == {"db":"veto_genesis_accept", "login":"veto_genesis_research_login",
                             "member":True, "privileged":False}, "NOT_RESTRICTED_ACCEPTANCE_DB")
        for symbol in SYMBOLS:
            indexed[symbol] = list(reversed(conn.execute("""select symbol,observed_ms,source_commit,artifact_id,evidence_id,raw_sha256,
                ceil(extract(epoch from finished_at)*1000)::bigint as available_ms
                from genesis.market_observations where symbol=%s and state='complete'
                and finished_at<=to_timestamp(%s/1000.0) order by observed_ms desc limit 2""", (symbol,cutoff)).fetchall()))
    store = configured_objects()
    results = {s: verify_pair(indexed[s],s,revision,cutoff,
        lambda row,symbol,now: contextual_agent.verify_observation(row,symbol,now,store),compare_memory) for s in SYMBOLS}
    print(json.dumps({"status":"PERSISTED_SEQUENCE_PASS","source_commit":revision,"symbols":results,
                      "api_revision_verified":False,"browser_verified":False,"rls_verified":False,
                      "quality_claim":"NOT_ESTABLISHED"},sort_keys=True))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("HOLD:", type(error).__name__)
        raise SystemExit(1) from None
