from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from typing import Awaitable, Callable, Mapping, Sequence

import asyncpg

from .shadow_execution import BookSnapshot, ShadowTradeResult, resolve_shadow_trade, simulate_market_fill


@dataclass(frozen=True)
class ShadowDecisionRecord:
    decision_id: str
    symbol: str
    side: str
    strategy_mode: str
    confidence: Decimal
    entry: Decimal
    stop: Decimal
    target: Decimal
    requested_qty: Decimal
    requested_notional_usd: Decimal
    expected_move_bps: Decimal
    expected_net_edge_bps: Decimal
    risk_reward: Decimal
    leverage: Decimal
    regime: Mapping[str, object]
    created_at: datetime


BookProvider = Callable[[str], Awaitable[tuple[BookSnapshot, datetime]]]
PricePathProvider = Callable[[str, datetime, str], Awaitable[Sequence[Decimal]]]


class ShadowOrchestrator:
    """Turns durable VETO ENTER decisions into cost-aware shadow outcomes.

    Idempotency is decision-based: one decision/session/exchange can produce at most one
    shadow trade. Market data is injected so the orchestrator can use live in-memory books
    or historical ClickHouse replay without changing the trade lifecycle logic.
    """

    def __init__(
        self,
        pool: asyncpg.Pool,
        *,
        session_id: str,
        exchange: str,
        book_provider: BookProvider,
        price_path_provider: PricePathProvider,
        taker_fee_bps: Decimal,
        funding_bps: Decimal = Decimal("0"),
        poll_seconds: float = 1.0,
        max_concurrent_trades: int = 8,
    ):
        self.pool = pool
        self.session_id = session_id
        self.exchange = exchange
        self.book_provider = book_provider
        self.price_path_provider = price_path_provider
        self.taker_fee_bps = taker_fee_bps
        self.funding_bps = funding_bps
        self.poll_seconds = poll_seconds
        self._sem = asyncio.Semaphore(max(1, max_concurrent_trades))
        self._active: set[str] = set()
        self._tasks: set[asyncio.Task] = set()

    async def run(self) -> None:
        try:
            while True:
                try:
                    for decision in await self.claim_candidates(limit=25):
                        if decision.decision_id in self._active:
                            continue
                        self._active.add(decision.decision_id)
                        task=asyncio.create_task(self._execute_guarded(decision),name=f"shadow:{decision.decision_id}")
                        self._tasks.add(task)
                        task.add_done_callback(self._tasks.discard)
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    await self._incident("SHADOW_ORCHESTRATOR", str(exc))
                await asyncio.sleep(self.poll_seconds)
        finally:
            for task in list(self._tasks): task.cancel()
            if self._tasks: await asyncio.gather(*self._tasks,return_exceptions=True)

    async def _execute_guarded(self, decision: ShadowDecisionRecord) -> None:
        try:
            async with self._sem:
                await self.execute_decision(decision)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            await self._incident("SHADOW_TRADE",f"decision={decision.decision_id} {exc}")
        finally:
            self._active.discard(decision.decision_id)

    async def claim_candidates(self, *, limit: int) -> list[ShadowDecisionRecord]:
        limit = max(1, min(int(limit), 100))
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                """select d.decision_id::text,d.instrument_id,d.direction,d.entry,d.stop,d.target,
                          d.position_size,d.account_size,d.horizon,d.strategy_tag,d.confidence,
                          d.expected_value,d.regime_probabilities,d.created_at
                   from veto.decision_records d
                   where d.decision in ('ENTER','ALLOW')
                     and d.entry is not null and d.stop is not null and d.target is not null
                     and d.position_size is not null and d.position_size > 0
                     and not exists (
                       select 1 from veto.shadow_trade_results s
                       where s.session_id=$1::uuid and s.exchange=$2 and s.decision_id=d.decision_id
                     )
                   order by d.created_at asc limit $3""",
                self.session_id,self.exchange,limit,
            )
        return [self._row_to_decision(row) for row in rows]

    def _row_to_decision(self, row: Mapping[str, object]) -> ShadowDecisionRecord:
        direction = str(row["direction"]).upper()
        side = "BUY" if direction in {"LONG","BUY"} else "SELL"
        entry = Decimal(str(row["entry"]))
        qty = Decimal(str(row["position_size"]))
        expected_value = dict(row["expected_value"] or {})
        expected_move = Decimal(str(expected_value.get("expected_move_bps") or expected_value.get("edge_bps") or 0))
        expected_net = Decimal(str(expected_value.get("net_edge_bps") or expected_move))
        risk = abs(entry - Decimal(str(row["stop"])))
        reward = abs(Decimal(str(row["target"])) - entry)
        rr = reward / risk if risk > 0 else Decimal("0")
        tag = str(row["strategy_tag"] or row["horizon"] or "INTRADAY").upper()
        mode = "SCALP" if "SCALP" in tag else "INTRADAY"
        requested_notional = entry * qty
        account_size = Decimal(str(row["account_size"] or 0))
        leverage = requested_notional / account_size if account_size > 0 else Decimal("1")
        regime = dict(row["regime_probabilities"] or {})
        if "primary" not in regime and regime:
            try: regime["primary"] = max(regime,key=lambda k: Decimal(str(regime[k])))
            except Exception: regime["primary"] = "UNKNOWN"
        return ShadowDecisionRecord(
            decision_id=str(row["decision_id"]),symbol=str(row["instrument_id"]),side=side,strategy_mode=mode,
            confidence=Decimal(str(row["confidence"] or 0)),entry=entry,stop=Decimal(str(row["stop"])),
            target=Decimal(str(row["target"])),requested_qty=qty,requested_notional_usd=requested_notional,
            expected_move_bps=expected_move,expected_net_edge_bps=expected_net,risk_reward=rr,leverage=leverage,
            regime=regime,created_at=row["created_at"],
        )

    async def execute_decision(self, decision: ShadowDecisionRecord) -> str | None:
        book, observed_at = await self.book_provider(decision.symbol)
        fill = simulate_market_fill(book, side=decision.side, quantity=decision.requested_qty)
        path = await self.price_path_provider(decision.symbol, observed_at, decision.strategy_mode)
        time_exit = path[-1] if path else None
        result = resolve_shadow_trade(
            side=decision.side,entry_fill=fill,stop_price=decision.stop,target_price=decision.target,
            future_prices=path,taker_fee_bps=self.taker_fee_bps,funding_bps=self.funding_bps,
            time_exit_price=time_exit,
        )
        return await self.persist(decision, book, observed_at, path, result)

    async def persist(
        self,
        decision: ShadowDecisionRecord,
        book: BookSnapshot,
        observed_at: datetime,
        path: Sequence[Decimal],
        result: ShadowTradeResult,
    ) -> str | None:
        entry = result.entry
        closed_at = datetime.now(timezone.utc) if result.exit_reason != "OPEN" else None
        book_json = json.dumps({
            "bids":[[str(x.price),str(x.qty)] for x in book.bids],
            "asks":[[str(x.price),str(x.qty)] for x in book.asks],
        })
        path_json = json.dumps({
            "points":len(path),"first":str(path[0]) if path else None,"last":str(path[-1]) if path else None,
        })
        metadata = json.dumps({"regime":decision.regime,"decision_created_at":decision.created_at.isoformat()})
        assumptions = json.dumps({"taker_fee_bps":str(self.taker_fee_bps),"funding_bps":str(self.funding_bps)})
        async with self.pool.acquire() as conn:
            row = await conn.fetchrow(
                """insert into veto.shadow_trade_results(
                     session_id,decision_id,exchange,symbol,strategy_mode,side,confidence,leverage,
                     requested_notional_usd,requested_qty,expected_move_bps,expected_net_edge_bps,risk_reward,
                     reference_mid,requested_entry,simulated_entry_vwap,entry_slippage_bps,filled_qty,unfilled_qty,
                     stop_price,target_price,exit_price,exit_reason,gross_pnl_usd,fees_usd,funding_usd,net_pnl_usd,
                     net_return_bps,mfe_bps,mae_bps,book_observed_at,closed_at,assumptions,entry_book,path_summary,metadata)
                   values($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,
                          $20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33::jsonb,$34::jsonb,$35::jsonb,$36::jsonb)
                   on conflict do nothing returning shadow_trade_id::text""",
                self.session_id,decision.decision_id,self.exchange,decision.symbol,decision.strategy_mode,decision.side,
                decision.confidence,decision.leverage,decision.requested_notional_usd,decision.requested_qty,
                decision.expected_move_bps,decision.expected_net_edge_bps,decision.risk_reward,book.mid,decision.entry,
                entry.vwap,entry.slippage_bps_vs_mid,entry.filled_qty,entry.unfilled_qty,decision.stop,decision.target,
                result.exit_price,result.exit_reason,result.gross_pnl_usd,result.fees_usd,result.funding_usd,
                result.net_pnl_usd,result.return_on_notional_bps,result.mfe_bps,result.mae_bps,observed_at,closed_at,
                assumptions,book_json,path_json,metadata,
            )
        return None if row is None else str(row["shadow_trade_id"])

    async def _incident(self, incident_type: str, detail: str) -> None:
        async with self.pool.acquire() as conn:
            await conn.execute(
                "insert into veto.execution_incidents(session_id,severity,incident_type,exchange,detail) values($1::uuid,'WARN',$2,$3,$4)",
                self.session_id,incident_type,self.exchange,detail[:2000],
            )
