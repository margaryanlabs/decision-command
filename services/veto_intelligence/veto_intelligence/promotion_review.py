from __future__ import annotations

from .connection import open_connection


async def open_review(dsn:str, shadow_version:str, actor:str) -> str:
    if not shadow_version.startswith("shadow-"):
        raise ValueError("Promotion review requires a shadow version.")
    if not actor.strip():
        raise ValueError("Actor is required.")
    conn=await open_connection(dsn)
    try:
        review_id=await conn.fetchval("select veto.open_promotion_review($1,$2)",shadow_version,actor.strip())
        return str(review_id)
    finally:
        await conn.close()


async def decide_review(dsn:str, review_id:str, decision:str, actor:str, rollback_plan:str|None=None, note:str|None=None) -> None:
    decision=decision.upper().strip()
    if decision not in {"APPROVE","REJECT"}:
        raise ValueError("Decision must be APPROVE or REJECT.")
    if not actor.strip():
        raise ValueError("Actor is required.")
    if decision=="APPROVE" and not (rollback_plan or "").strip():
        raise ValueError("Rollback plan is required for approval.")
    conn=await open_connection(dsn)
    try:
        await conn.execute("select veto.decide_promotion_review($1::uuid,$2,$3,$4,$5)",review_id,decision,actor.strip(),rollback_plan,note)
    finally:
        await conn.close()
