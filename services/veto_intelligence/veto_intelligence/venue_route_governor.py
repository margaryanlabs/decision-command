from __future__ import annotations

import json
from dataclasses import asdict
from decimal import Decimal
from typing import Iterable

import asyncpg

from .venue_router import VenueCandidate, VenueRoute, route_venue


class VenueRouteGovernor:
    def __init__(self, pool: asyncpg.Pool):
        self.pool = pool

    async def choose(
        self,
        *,
        session_id: str | None,
        decision_id: str | None,
        canonical_symbol: str,
        side: str,
        requested_notional_usd: Decimal,
        candidates: Iterable[VenueCandidate],
    ) -> VenueRoute:
        candidates = tuple(candidates)
        route = route_venue(candidates)
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.venue_route_decisions(
                     session_id,decision_id,canonical_symbol,side,requested_notional_usd,selected_exchange,
                     action,route_score,expected_cost_bps,reason,candidates)
                   values($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)""",
                session_id,decision_id,canonical_symbol,side,requested_notional_usd,route.exchange,
                route.action,route.score,route.expected_cost_bps,route.reason,
                json.dumps([asdict(c) for c in candidates],default=str),
            )
        return route
