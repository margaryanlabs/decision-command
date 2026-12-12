"""Actor-scoped, bounded conversation storage. Only server-created replies are saved."""
import json
from . import db
from psycopg.types.json import Jsonb

MAX_CONVERSATIONS = 40
MAX_TURNS = 20
EVIDENCE_TOOLS = frozenset(("market", "challenge", "macro", "memory", "sentinel", "microstructure"))
EVIDENCE_STATES = frozenset(("OBSERVED", "HISTORICAL_STALE", "UNAVAILABLE",
    "NO_VERIFIED_OBSERVATION", "NO_MEMORY", "NO_MACRO_CONTEXT", "NO_CURRENT_MACRO_CONTEXT",
    "NOT_CONFIGURED", "NO_WATCHES", "NO_MICROSTRUCTURE"))


class Conflict(ValueError):
    pass


def combine(question, previous):
    current = question.strip()
    if not 3 <= len(current) <= 1600:
        raise ValueError("QUESTION_LENGTH")
    if previous is None:
        return current
    combined = "Previous question / Предыдущий вопрос: " + previous + "\nCurrent question / Текущий вопрос: " + current
    if len(combined) > 1600:
        raise ValueError("CONTEXT_LENGTH")
    return combined


def validate_reply(reply):
    if (not isinstance(reply, dict) or reply.get("version") != "contextual-agent-v1"
        or reply.get("decision") != "WAIT" or reply.get("grants_execution_authority") is not False
        or reply.get("mode") != "RULE_BASED" or type(reply.get("llm_calls_attempted")) is not int
        or reply["llm_calls_attempted"] != 0
        or reply.get("quality_claim") != "NOT_ESTABLISHED"
        or not isinstance(reply.get("answer"), str) or not reply["answer"].strip()
        or len(reply["answer"].encode("utf-16-le")) > 32_000
        or not isinstance(reply.get("evidence"), list)
        or not 1 <= len(reply["evidence"]) <= len(EVIDENCE_TOOLS)
        or len(json.dumps(reply, ensure_ascii=False, allow_nan=False).encode()) > 500_000):
        raise ValueError("INVALID_REPLY")
    # Validate the shared envelope, not source authenticity or factual correctness.
    seen = set()
    for row in reply["evidence"]:
        if (not isinstance(row, dict) or set(row) != {"tool", "payload"}
                or not isinstance(row["tool"], str) or row["tool"] not in EVIDENCE_TOOLS
                or row["tool"] in seen or not isinstance(row["payload"], dict)
                or not isinstance(row["payload"].get("state"), str)
                or row["payload"]["state"] not in EVIDENCE_STATES
                or (row["payload"]["state"] not in ("OBSERVED", "HISTORICAL_STALE")
                    and set(row["payload"]) != {"state"})):
            raise ValueError("INVALID_REPLY")
        seen.add(row["tool"])
    if "research" in reply:
        from .research_passport import verify_report
        verify_report(reply["research"], reply["evidence"], reply["answer"])
    return reply


def lock(conn, actor):
    conn.execute("select pg_advisory_xact_lock(hashtextextended(%s,45045))", (str(actor),))


def list_conversations(actor):
    with db.session(actor) as conn:
        rows = conn.execute("""select conversation_id, min(created_at) as created_at,
          max(created_at) as updated_at, count(*) as turns
          from genesis.ai_dialogue_turns where actor=%s group by conversation_id
          order by updated_at desc,conversation_id limit 40""", (actor,)).fetchall()
    return {"version":"ai-dialogue-v1","conversations":rows}


def read_conversation(actor, conversation):
    with db.session(actor) as conn:
        rows = conn.execute("""select request_id,ordinal,symbol,locale,question,include_previous,state,reply,created_at
          from genesis.ai_dialogue_turns where actor=%s and conversation_id=%s order by ordinal limit 20""",
          (actor,conversation)).fetchall()
    return {"version":"ai-dialogue-v1","conversation_id":conversation,"turns":rows}


def reserve(actor, req, *, strict_latest=False):
    with db.session(actor) as conn:
        lock(conn,actor)
        rows = conn.execute("""select request_id,ordinal,symbol,locale,question,include_previous,state,reply
          from genesis.ai_dialogue_turns where actor=%s and conversation_id=%s order by ordinal""",
          (actor,req.conversation_id)).fetchall()
        for row in rows:
            if row["request_id"] == req.request_id:
                if (row["symbol"],row["locale"],row["question"],row["include_previous"]) != (
                     req.symbol,req.locale,req.question,req.include_previous):
                    raise Conflict("REQUEST_REUSED")
                if row["state"] == "complete":
                    return None,row["reply"],None
                raise Conflict("REQUEST_ALREADY_RESERVED")
        if any(row["state"] == "pending" for row in rows):
            raise Conflict("CONVERSATION_PENDING")
        if len(rows) >= MAX_TURNS:
            raise Conflict("TURN_LIMIT")
        if not rows:
            n=conn.execute("""select count(distinct conversation_id) as n from genesis.ai_dialogue_turns
              where actor=%s""",(actor,)).fetchone()["n"]
            if n>=MAX_CONVERSATIONS:
                raise Conflict("CONVERSATION_LIMIT")
        if req.include_previous and strict_latest:
            from .unified_runtime import strict_prior
            try:
                previous=strict_prior(rows,symbol=req.symbol,locale=req.locale,validate_native=validate_reply)
            except ValueError:
                raise Conflict("NO_MATCHING_CONTEXT") from None
        else:
            previous=next((r["question"] for r in reversed(rows) if r["state"]=="complete"
                           and r["symbol"]==req.symbol and r["locale"]==req.locale),None) if req.include_previous else None
        if req.include_previous and previous is None:
            raise Conflict("NO_MATCHING_CONTEXT")
        question=combine(req.question,previous)
        reservation=conn.execute("""insert into genesis.ai_dialogue_turns
          (actor,conversation_id,request_id,ordinal,symbol,locale,question,include_previous)
          values(%s,%s,%s,%s,%s,%s,%s,%s) returning reservation_id""",
          (actor,req.conversation_id,req.request_id,len(rows)+1,req.symbol,req.locale,req.question,req.include_previous)).fetchone()["reservation_id"]
    return question,None,reservation


def finish(actor, req, reservation, reply):
    if reply is not None:
        validate_reply(reply)
    with db.session(actor) as conn:
        row=conn.execute("""update genesis.ai_dialogue_turns set state=%s,reply=%s
           where actor=%s and conversation_id=%s and request_id=%s and reservation_id=%s and state='pending'
           returning request_id""",
           ("complete" if reply is not None else "failed",Jsonb(reply) if reply is not None else None,
            actor,req.conversation_id,req.request_id,reservation)).fetchone()
        return row is not None


def delete_conversation(actor, conversation):
    with db.session(actor) as conn:
        lock(conn,actor)
        conn.execute("delete from genesis.ai_dialogue_turns where actor=%s and conversation_id=%s",(actor,conversation))
    return {"version":"ai-dialogue-v1","conversation_id":conversation,"deleted":True}
