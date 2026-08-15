from __future__ import annotations

import json
from dataclasses import asdict
from typing import Iterable

import asyncpg

from .offline_policy_optimizer import PolicyCandidate, PolicyEpisode, select_shadow_policy
from .policy_promotion import decide_shadow_policy_role


class PolicyRegistryGovernor:
    def __init__(self, pool: asyncpg.Pool):
        self.pool = pool

    async def evaluate_and_register(
        self,
        *,
        exchange: str,
        symbol: str,
        primary_regime: str,
        candidates: Iterable[PolicyCandidate],
        episodes: list[PolicyEpisode],
        independent_windows: int = 1,
        incumbent_eval_mean_bps=None,
    ):
        best = select_shadow_policy(candidates, episodes)
        if best is None:
            return None
        role = decide_shadow_policy_role(
            best,
            independent_windows=independent_windows,
            incumbent_eval_mean_bps=incumbent_eval_mean_bps,
        )
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                evaluation_id = await conn.fetchval(
                    """insert into veto.offline_policy_evaluations(
                         exchange,symbol,primary_regime,policy_name,train_n,eval_n,train_mean_bps,eval_mean_bps,
                         eval_win_rate,eval_drawdown_bps,stability_ratio,action,reason,policy)
                       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb) returning id""",
                    exchange,symbol,primary_regime,best.candidate.name,best.train_n,best.eval_n,best.train_mean_bps,
                    best.eval_mean_bps,best.eval_win_rate,best.eval_drawdown_bps,best.stability_ratio,best.action,best.reason,
                    json.dumps(asdict(best.candidate),default=str),
                )
                await conn.execute(
                    """update veto.shadow_policy_registry set revoked_at=now()
                       where exchange=$1 and symbol=$2 and primary_regime=$3 and policy_name=$4 and revoked_at is null""",
                    exchange,symbol,primary_regime,best.candidate.name,
                )
                await conn.execute(
                    """insert into veto.shadow_policy_registry(
                         exchange,symbol,primary_regime,policy_name,role,allocation_cap,source_evaluation_id,metadata)
                       values($1,$2,$3,$4,$5,$6,$7,$8::jsonb)""",
                    exchange,symbol,primary_regime,best.candidate.name,role.role,role.allocation_cap,evaluation_id,
                    json.dumps({"reason":role.reason,"evaluation_action":best.action},default=str),
                )
        return best, role
