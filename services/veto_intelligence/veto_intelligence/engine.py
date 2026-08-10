from __future__ import annotations

import asyncio
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

from .db import VetoStore
from .features import RollingFeatureState, book_metrics, build_features
from .models import BookTop, LiquidationEvent, TradeEvent
from .safety import score_market, tactical_action


class MarketSafetyEngine:
    def __init__(self, store: VetoStore):
        self.store = store
        self.trades: dict[str, deque[TradeEvent]] = defaultdict(lambda: deque(maxlen=5000))
        self.liquidations: dict[str, deque[LiquidationEvent]] = defaultdict(lambda: deque(maxlen=2000))
        self.books: dict[str, BookTop] = {}
        self.states: dict[str, RollingFeatureState] = defaultdict(RollingFeatureState.create)
        self.last_mid: dict[str, float] = {}
        self.last_emit: dict[str, datetime] = {}

    async def handle(self, kind: str, payload: object):
        if kind == "trade" and isinstance(payload, TradeEvent):
            self.trades[payload.symbol].append(payload)
            await self.store.write_trade(payload)
        elif kind == "liquidation" and isinstance(payload, LiquidationEvent):
            self.liquidations[payload.symbol].append(payload)
            await self.store.write_liquidation(payload)
        elif kind == "book" and isinstance(payload, BookTop):
            self.books[payload.symbol] = payload
            metrics = book_metrics(payload)
            await self.store.write_book(payload, metrics)
            await self._maybe_score(payload.symbol)

    async def _maybe_score(self, symbol: str):
        now = datetime.now(timezone.utc)
        if (now - self.last_emit.get(symbol, datetime.min.replace(tzinfo=timezone.utc))).total_seconds() < 1:
            return
        book = self.books.get(symbol)
        if not book or not book.mid:
            return
        cutoff = now - timedelta(seconds=30)
        recent_trades = [x for x in self.trades[symbol] if x.ts >= cutoff]
        recent_liq = [x for x in self.liquidations[symbol] if x.ts >= cutoff]
        prior = self.last_mid.get(symbol, book.mid)
        return_bps = 0.0 if prior <= 0 else (book.mid - prior) / prior * 10_000
        features = build_features(
            book,
            recent_trades,
            recent_liq,
            state=self.states[symbol],
            return_bps=return_bps,
        )
        safety = score_market(features)
        action, confidence = tactical_action(safety, directional_alignment=features.get("order_flow_imbalance", 0.0))
        await self.store.write_feature_snapshot(symbol, features, ["bybit"], "1s")
        await self.store.write_safety(symbol, safety)
        if self.store.pool:
            async with self.store.pool.acquire() as conn:
                await conn.execute(
                    """insert into veto.signal_observations(symbol,signal_type,direction,score,action,confidence,evidence,expires_at,model_version)
                    values($1,'market_safety','neutral',$2,$3,$4,$5::jsonb,now()+interval '15 seconds','safety-v0.1')""",
                    symbol,
                    safety.safety_score,
                    action,
                    confidence,
                    __import__('json').dumps({"verdict": safety.verdict, "reasons": safety.reasons}),
                )
        self.last_mid[symbol] = book.mid
        self.last_emit[symbol] = now
