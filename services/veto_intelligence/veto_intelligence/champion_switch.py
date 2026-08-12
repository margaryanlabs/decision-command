from __future__ import annotations

from .connection import open_connection


async def open_switch_case(dsn:str,comparison_session_id:str,actor:str,canary_hours:int=24)->str:
    if not actor.strip():
        raise ValueError("Actor required.")
    if canary_hours<6 or canary_hours>168:
        raise ValueError("Canary duration must be 6..168 hours.")
    conn=await open_connection(dsn)
    try:
        value=await conn.fetchval("select veto.open_champion_switch_case($1::uuid,$2,$3)",comparison_session_id,actor.strip(),canary_hours)
        return str(value)
    finally:
        await conn.close()


async def start_canary(dsn:str,case_id:str,actor:str)->None:
    if not actor.strip():
        raise ValueError("Actor required.")
    conn=await open_connection(dsn)
    try:
        await conn.execute("select veto.start_champion_canary($1::uuid,$2)",case_id,actor.strip())
    finally:
        await conn.close()


async def decide_switch(dsn:str,case_id:str,actor:str,action:str,note:str|None=None)->None:
    action=action.upper().strip()
    if not actor.strip():
        raise ValueError("Actor required.")
    if action not in {"READY","REJECT"}:
        raise ValueError("Action must be READY or REJECT.")
    conn=await open_connection(dsn)
    try:
        await conn.execute("select veto.decide_champion_switch($1::uuid,$2,$3,$4)",case_id,actor.strip(),action,note)
    finally:
        await conn.close()
