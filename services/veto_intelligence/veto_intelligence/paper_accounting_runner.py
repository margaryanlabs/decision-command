from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import Any

import asyncpg

from .paper_capital_context import load_bound_paper_capital_context
from .paper_risk import PAPER_ACCOUNTING_VERSION, PaperFill, PaperPosition, apply_perpetual_fill


PAPER_MARK_RUNTIME_VERSION = "paper-mark-v1"
PAPER_ACCOUNTING_RUNTIME_VERSION = "paper-accounting-runner-v1"
MAX_MARK_AGE_SECONDS = 30


def _age_seconds(ts: datetime | None, now: datetime) -> float | None:
    if ts is None:
        return None
    value = ts if ts.tzinfo is not None else ts.replace(tzinfo=timezone.utc)
    return max(0.0, (now - value.astimezone(timezone.utc)).total_seconds())


def _position_payload(row: asyncpg.Record | dict[str, Any] | None) -> dict[str, Any] | None:
    if row is None:
        return None
    source = dict(row)
    return {
        "symbol": str(source["symbol"]),
        "side": str(source["side"]),
        "size_base": float(source["size_base"]),
        "entry_price": float(source["entry_price"]),
        "mark_price": float(source["mark_price"] or source["entry_price"]),
        "notional_usd": float(source["notional_usd"]),
        "unrealized_pnl_usd": float(source["unrealized_pnl_usd"]),
        "leverage": float(source["leverage"]),
        "instrument_mode": str(source["instrument_mode"]),
        "margin_mode": str(source["margin_mode"]),
    }


def _position_model(row: asyncpg.Record | dict[str, Any] | None) -> PaperPosition | None:
    payload = _position_payload(row)
    if payload is None:
        return None
    return PaperPosition(
        symbol=payload["symbol"],
        side=payload["side"],
        size_base=payload["size_base"],
        entry_price=payload["entry_price"],
        mark_price=payload["mark_price"],
        leverage=payload["leverage"],
        instrument_mode=payload["instrument_mode"],
        margin_mode=payload["margin_mode"],
    )


async def mark_bound_paper_positions(pool: asyncpg.Pool) -> int:
    """Mark simulated positions from fresh canonical market features only."""
    now = datetime.now(timezone.utc)
    async with pool.acquire() as conn:
        context, _ = await load_bound_paper_capital_context(conn)
        if context is None:
            return 0
        rows = await conn.fetch(
            """select paper_position_id::text paper_position_id,symbol,side,size_base::float size_base,
                      entry_price::float entry_price,leverage::float leverage
                 from veto.paper_portfolio_positions
                where paper_portfolio_id=$1::uuid and size_base>0
                order by symbol,side""",
            context.paper_portfolio_id,
        )
        updated = 0
        for row in rows:
            feature = await conn.fetchrow(
                """select event_ts,mid_price::float mid_price
                     from veto.feature_snapshots
                    where upper(symbol)=upper($1)
                    order by event_ts desc limit 1""",
                row["symbol"],
            )
            if feature is None:
                continue
            age = _age_seconds(feature["event_ts"], now)
            mark = float(feature["mid_price"] or 0.0)
            if age is None or age > MAX_MARK_AGE_SECONDS or mark <= 0:
                continue
            quantity = float(row["size_base"])
            entry = float(row["entry_price"])
            direction = -1.0 if str(row["side"]) == "SHORT" else 1.0
            unrealized = direction * (mark - entry) * quantity
            result = await conn.execute(
                """update veto.paper_portfolio_positions
                      set mark_price=$2,notional_usd=$3,unrealized_pnl_usd=$4,updated_at=now()
                    where paper_position_id=$1::uuid""",
                row["paper_position_id"],
                mark,
                abs(quantity * mark),
                unrealized,
            )
            updated += int(result.endswith("1"))
        return updated


async def _halt_reconciliation(
    conn: asyncpg.Connection,
    *,
    paper_portfolio_id: str,
    intent_id: str,
    fill_id: str,
    code: str,
    detail: dict[str, Any],
) -> None:
    await conn.execute(
        """update veto.paper_portfolio_risk_state
              set kill_switch=true,updated_at=now()
            where paper_portfolio_id=$1::uuid""",
        paper_portfolio_id,
    )
    fingerprint = hashlib.sha256(f"{fill_id}:{code}".encode()).hexdigest()
    await conn.execute(
        """insert into veto.paper_execution_reconciliation_findings(
             intent_id,fill_id,observed_at,state,code,detail,fingerprint,methodology_version)
           values($1::uuid,$2::uuid,now(),'HALT',$3,$4::jsonb,$5,'paper-accounting-reconciliation-v1')
           on conflict(fingerprint) do nothing""",
        intent_id, fill_id, code, json.dumps(detail), fingerprint,
    )


async def apply_pending_paper_fills(pool: asyncpg.Pool, *, limit: int = 100) -> int:
    """Apply modeled PERPETUAL fills exactly once to the bound PAPER ledger."""
    if limit <= 0:
        raise ValueError("limit must be positive")
    async with pool.acquire() as conn:
        pending = await conn.fetch(
            """select f.fill_id::text fill_id,f.intent_id::text intent_id,
                      f.reference_price::float reference_price,f.fill_price::float fill_price,
                      f.filled_quantity::float filled_quantity,f.filled_notional_usd::float filled_notional_usd,
                      f.filled_at,i.paper_portfolio_id::text paper_portfolio_id,i.instrument_id,i.side,
                      i.instrument_mode,i.margin_mode,i.position_mode,i.leverage::float leverage,
                      i.mode,i.gate_decision
                 from veto.paper_execution_fills f
                 join veto.paper_execution_intents i on i.intent_id=f.intent_id
                 left join veto.paper_fill_applications a on a.fill_id=f.fill_id
                where a.fill_id is null
                  and i.paper_portfolio_id is not null
                order by f.filled_at asc
                limit $1""",
            limit,
        )
    applied = 0
    for pending_row in pending:
        row = dict(pending_row)
        async with pool.acquire() as conn:
            async with conn.transaction():
                locked_fill = await conn.fetchval(
                    "select fill_id from veto.paper_execution_fills where fill_id=$1::uuid for update",
                    row["fill_id"],
                )
                if locked_fill is None:
                    continue
                already = await conn.fetchval(
                    "select fill_id from veto.paper_fill_applications where fill_id=$1::uuid",
                    row["fill_id"],
                )
                if already is not None:
                    continue
                context, gap = await load_bound_paper_capital_context(conn)
                if context is None or context.paper_portfolio_id != row["paper_portfolio_id"]:
                    await _halt_reconciliation(
                        conn,
                        paper_portfolio_id=row["paper_portfolio_id"],
                        intent_id=row["intent_id"],
                        fill_id=row["fill_id"],
                        code="PAPER_BINDING_MISMATCH",
                        detail={"binding_gap": gap},
                    )
                    continue
                if row["mode"] != "PAPER" or row["gate_decision"] != "ACCEPT":
                    await _halt_reconciliation(
                        conn,
                        paper_portfolio_id=context.paper_portfolio_id,
                        intent_id=row["intent_id"],
                        fill_id=row["fill_id"],
                        code="NON_ACCEPTED_FILL_PRESENT",
                        detail={"mode": row["mode"], "gate_decision": row["gate_decision"]},
                    )
                    continue
                if row["instrument_mode"] != "PERPETUAL" or row["position_mode"] != "ONE_WAY":
                    await _halt_reconciliation(
                        conn,
                        paper_portfolio_id=context.paper_portfolio_id,
                        intent_id=row["intent_id"],
                        fill_id=row["fill_id"],
                        code="UNSUPPORTED_PAPER_POSITION_MODE",
                        detail={
                            "instrument_mode": row["instrument_mode"],
                            "position_mode": row["position_mode"],
                        },
                    )
                    continue

                portfolio = await conn.fetchrow(
                    """select cash_usd::float cash_usd,realized_pnl_usd::float realized_pnl_usd,
                              starting_equity_usd::float starting_equity_usd
                         from veto.paper_portfolios
                        where paper_portfolio_id=$1::uuid and status='ACTIVE'
                        for update""",
                    context.paper_portfolio_id,
                )
                if portfolio is None:
                    continue
                position_rows = await conn.fetch(
                    """select paper_position_id::text paper_position_id,symbol,side,
                              size_base::float size_base,notional_usd::float notional_usd,
                              entry_price::float entry_price,mark_price::float mark_price,
                              unrealized_pnl_usd::float unrealized_pnl_usd,leverage::float leverage,
                              instrument_mode,margin_mode,opened_at
                         from veto.paper_portfolio_positions
                        where paper_portfolio_id=$1::uuid and upper(symbol)=upper($2) and size_base>0
                        order by side
                        for update""",
                    context.paper_portfolio_id, row["instrument_id"],
                )
                if len(position_rows) > 1:
                    await _halt_reconciliation(
                        conn,
                        paper_portfolio_id=context.paper_portfolio_id,
                        intent_id=row["intent_id"],
                        fill_id=row["fill_id"],
                        code="ONE_WAY_POSITION_CONFLICT",
                        detail={"position_count": len(position_rows)},
                    )
                    continue
                existing_row = position_rows[0] if position_rows else None
                existing = _position_model(existing_row)
                fill = PaperFill(
                    symbol=str(row["instrument_id"]),
                    side=str(row["side"]),
                    quantity=float(row["filled_quantity"]),
                    reference_price=float(row["reference_price"]),
                    fill_price=float(row["fill_price"]),
                    leverage=float(row["leverage"] or 1.0),
                    instrument_mode=str(row["instrument_mode"]),
                    margin_mode=str(row["margin_mode"]),
                )
                result = apply_perpetual_fill(existing, fill)
                before = _position_payload(existing_row)

                cash_after = float(portfolio["cash_usd"]) + result.realized_pnl_delta_usd
                realized_after = float(portfolio["realized_pnl_usd"]) + result.realized_pnl_delta_usd
                other_unrealized = await conn.fetchval(
                    """select coalesce(sum(unrealized_pnl_usd),0)::float
                         from veto.paper_portfolio_positions
                        where paper_portfolio_id=$1::uuid
                          and upper(symbol)<>upper($2)""",
                    context.paper_portfolio_id,row["instrument_id"],
                )
                next_symbol_unrealized = result.position.unrealized_pnl_usd if result.position is not None else 0.0
                predicted_equity = cash_after + float(other_unrealized or 0.0) + next_symbol_unrealized
                if cash_after <= 0 or predicted_equity <= 0:
                    await _halt_reconciliation(
                        conn,
                        paper_portfolio_id=context.paper_portfolio_id,
                        intent_id=row["intent_id"],
                        fill_id=row["fill_id"],
                        code="PAPER_EQUITY_EXHAUSTED",
                        detail={
                            "cash_after_usd": cash_after,
                            "predicted_equity_after_usd": predicted_equity,
                        },
                    )
                    continue

                opened_at = existing_row["opened_at"] if existing_row is not None and not result.flipped else None
                if existing_row is not None:
                    await conn.execute(
                        "delete from veto.paper_portfolio_positions where paper_position_id=$1::uuid",
                        existing_row["paper_position_id"],
                    )
                if result.position is not None:
                    p = result.position
                    await conn.execute(
                        """insert into veto.paper_portfolio_positions(
                             paper_portfolio_id,symbol,side,size_base,notional_usd,entry_price,
                             mark_price,unrealized_pnl_usd,leverage,liquidation_price,
                             instrument_mode,margin_mode,opened_at,updated_at)
                           values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,null,$10,$11,coalesce($12,now()),now())""",
                        context.paper_portfolio_id,p.symbol,p.side,p.size_base,p.notional_usd,
                        p.entry_price,p.mark_price,p.unrealized_pnl_usd,p.leverage,
                        p.instrument_mode,p.margin_mode,opened_at,
                    )

                await conn.execute(
                    """update veto.paper_portfolios
                          set cash_usd=$2,realized_pnl_usd=$3,updated_at=now()
                        where paper_portfolio_id=$1::uuid""",
                    context.paper_portfolio_id,cash_after,realized_after,
                )
                total_unrealized = await conn.fetchval(
                    """select coalesce(sum(unrealized_pnl_usd),0)::float
                         from veto.paper_portfolio_positions
                        where paper_portfolio_id=$1::uuid""",
                    context.paper_portfolio_id,
                )
                equity_after = cash_after + float(total_unrealized or 0.0)
                if abs(equity_after - predicted_equity) > max(0.01, abs(predicted_equity) * 1e-8):
                    raise RuntimeError("PAPER_ACCOUNTING_PREDICTION_MISMATCH")

                risk = await conn.fetchrow(
                    """select session_date,session_start_equity_usd::float session_start_equity_usd,
                              high_watermark_equity_usd::float high_watermark_equity_usd,
                              consecutive_losses,kill_switch
                         from veto.paper_portfolio_risk_state
                        where paper_portfolio_id=$1::uuid for update""",
                    context.paper_portfolio_id,
                )
                if risk is None:
                    await conn.execute(
                        """insert into veto.paper_portfolio_risk_state(
                             paper_portfolio_id,session_date,session_start_equity_usd,
                             high_watermark_equity_usd,consecutive_losses,kill_switch)
                           values($1::uuid,current_date,$2,$2,0,true)""",
                        context.paper_portfolio_id,float(portfolio["starting_equity_usd"]),
                    )
                    risk = await conn.fetchrow(
                        """select session_date,session_start_equity_usd::float session_start_equity_usd,
                                  high_watermark_equity_usd::float high_watermark_equity_usd,
                                  consecutive_losses,kill_switch
                             from veto.paper_portfolio_risk_state
                            where paper_portfolio_id=$1::uuid for update""",
                        context.paper_portfolio_id,
                    )
                consecutive = int(risk["consecutive_losses"])
                if result.realized_pnl_delta_usd < -1e-9:
                    consecutive += 1
                elif result.realized_pnl_delta_usd > 1e-9:
                    consecutive = 0
                high_water = max(float(risk["high_watermark_equity_usd"]), equity_after)
                await conn.execute(
                    """update veto.paper_portfolio_risk_state
                          set high_watermark_equity_usd=$2,consecutive_losses=$3,updated_at=now()
                        where paper_portfolio_id=$1::uuid""",
                    context.paper_portfolio_id,high_water,consecutive,
                )

                after_row = await conn.fetchrow(
                    """select symbol,side,size_base::float size_base,notional_usd::float notional_usd,
                              entry_price::float entry_price,mark_price::float mark_price,
                              unrealized_pnl_usd::float unrealized_pnl_usd,leverage::float leverage,
                              instrument_mode,margin_mode
                         from veto.paper_portfolio_positions
                        where paper_portfolio_id=$1::uuid and upper(symbol)=upper($2) and size_base>0
                        limit 1""",
                    context.paper_portfolio_id,row["instrument_id"],
                )
                risk_payload = {
                    "runtime_version": PAPER_ACCOUNTING_RUNTIME_VERSION,
                    "session_start_equity_usd": float(risk["session_start_equity_usd"]),
                    "high_watermark_equity_usd": high_water,
                    "consecutive_losses": consecutive,
                    "kill_switch": bool(risk["kill_switch"]),
                    "source_class": "PAPER_SIMULATED",
                    "grants_live_execution_authority": False,
                }
                await conn.execute(
                    """insert into veto.paper_fill_applications(
                         fill_id,intent_id,paper_portfolio_id,applied_at,realized_pnl_delta_usd,
                         modeled_transaction_cost_usd,closed_quantity,opened_quantity,flipped,
                         cash_after_usd,equity_after_usd,position_before,position_after,
                         risk_state_after,source_class,grants_live_execution_authority,methodology_version)
                       values($1::uuid,$2::uuid,$3::uuid,now(),$4,$5,$6,$7,$8,$9,$10,
                              $11::jsonb,$12::jsonb,$13::jsonb,'PAPER_SIMULATED',false,$14)""",
                    row["fill_id"],row["intent_id"],context.paper_portfolio_id,
                    result.realized_pnl_delta_usd,result.modeled_transaction_cost_usd,
                    result.closed_quantity,result.opened_quantity,result.flipped,
                    cash_after,equity_after,
                    json.dumps(before) if before is not None else None,
                    json.dumps(_position_payload(after_row)) if after_row is not None else None,
                    json.dumps(risk_payload),PAPER_ACCOUNTING_VERSION,
                )
                applied += 1
    return applied
