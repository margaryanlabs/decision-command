from __future__ import annotations

from dataclasses import asdict
from typing import Sequence

import asyncpg

from .component_challenger_generator import ChallengerProposal, generate_component_challenger
from .component_policy_attribution import ComponentAttribution, ComponentEpisode, attribute_policy_decay
from .offline_policy_optimizer import PolicyCandidate


class ComponentAttributionGovernor:
    """Persist component-level decay attribution and bounded SHADOW challenger proposals."""

    def __init__(self, pool: asyncpg.Pool):
        self.pool = pool

    async def evaluate(
        self,
        *,
        policy_id: str,
        exchange: str,
        symbol: str,
        primary_regime: str,
        incumbent: PolicyCandidate,
        episodes: Sequence[ComponentEpisode],
    ) -> tuple[ComponentAttribution, ChallengerProposal]:
        attribution = attribute_policy_decay(episodes)
        challenger = generate_component_challenger(incumbent, attribution)

        async with self.pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute(
                    """insert into veto.policy_component_attributions
                       (policy_id,exchange,symbol,primary_regime,component,sample_size,
                        improvement_bps,improvement_rate,confidence,reason,metadata)
                       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)""",
                    policy_id,
                    exchange,
                    symbol,
                    primary_regime,
                    attribution.component,
                    attribution.sample_size,
                    attribution.improvement_bps,
                    attribution.improvement_rate,
                    attribution.confidence,
                    attribution.reason,
                    "{}",
                )
                candidate_json = asdict(challenger.candidate) if challenger.candidate is not None else None
                await conn.execute(
                    """insert into veto.policy_component_challengers
                       (incumbent_policy_id,challenger_policy_id,changed_component,
                        shadow_allocation_cap,status,reason,candidate)
                       values($1,$2,$3,$4,$5,$6,$7::jsonb)""",
                    policy_id,
                    challenger.candidate.name if challenger.candidate is not None else None,
                    challenger.changed_component,
                    challenger.shadow_allocation_cap,
                    "PROPOSED" if challenger.candidate is not None else "REJECTED",
                    challenger.reason,
                    None if candidate_json is None else __import__("json").dumps(candidate_json, default=str),
                )
        return attribution, challenger
