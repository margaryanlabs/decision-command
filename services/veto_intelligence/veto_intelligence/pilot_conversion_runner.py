from __future__ import annotations

import asyncio
import json

import asyncpg

from .pilot_conversion import (
    PilotCommercialInputs,
    PilotSuccessCriteria,
    recommend_commercial_contract,
)


def _as_json(value):
    if isinstance(value, str):
        try:
            return json.loads(value)
        except Exception:
            return {}
    return value or {}


async def recompute_pilot_conversions(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        if not await conn.fetchval("select to_regclass('veto.pilot_commercial_recommendations')"):
            return 0
        workspaces = await conn.fetch(
            """select workspace_id,success_criteria,requested_scope,commercial_terms_locked_at
               from veto.pilot_workspaces where status in ('ACTIVE','PAUSED')"""
        )
        written = 0
        for workspace in workspaces:
            report = await conn.fetchrow(
                """select * from veto.pilot_outcome_reports
                   where workspace_id=$1
                   order by case window_days when 90 then 3 when 30 then 2 else 1 end desc,
                            generated_at desc
                   limit 1""",
                workspace["workspace_id"],
            )
            if not report:
                continue

            criteria_raw = _as_json(workspace["success_criteria"])
            scope = _as_json(workspace["requested_scope"])
            criteria = PilotSuccessCriteria(
                minimum_verified_outcomes=int(criteria_raw.get("minimum_verified_outcomes", 30)),
                maximum_false_veto_rate=float(criteria_raw.get("maximum_false_veto_rate", 0.35)),
                minimum_positive_net_edge_rate=float(criteria_raw.get("minimum_positive_net_edge_rate", 0.50)),
                minimum_mean_net_edge_bps=float(criteria_raw.get("minimum_mean_net_edge_bps", 0.0)),
                require_attributed_report=bool(criteria_raw.get("require_attributed_report", True)),
            )
            active_users = int(await conn.fetchval(
                "select count(*) from veto.pilot_workspace_members where workspace_id=$1",
                workspace["workspace_id"],
            ) or 0)
            assets = scope.get("assets") or []
            accounts = scope.get("accounts", 1)
            modules = tuple(str(x) for x in (scope.get("modules") or []))
            recommendation = recommend_commercial_contract(
                PilotCommercialInputs(
                    verified_24h_outcomes=int(report["verified_24h_outcomes"] or 0),
                    attribution_status=str(report["attribution_status"]),
                    false_veto_count=int(report["false_veto_count"] or 0),
                    true_veto_count=int(report["true_veto_count"] or 0),
                    mean_realized_net_edge_bps=None if report["mean_realized_net_edge_bps"] is None else float(report["mean_realized_net_edge_bps"]),
                    positive_net_edge_rate=None if report["positive_net_edge_rate"] is None else float(report["positive_net_edge_rate"]),
                    active_users=active_users,
                    requested_assets=len(assets),
                    requested_accounts=int(accounts or 1),
                    requested_modules=modules,
                ),
                criteria,
            )

            if workspace["commercial_terms_locked_at"] is None:
                recommendation = type(recommendation)(
                    status="HOLD",
                    criteria_passed=False,
                    annual_price_usd=None,
                    pricing_tier=None,
                    reasons=("pilot success criteria and requested scope are not locked", *recommendation.reasons),
                    evidence=dict(recommendation.evidence) | {"commercial_terms_locked": False},
                    methodology_version=recommendation.methodology_version,
                )
            else:
                recommendation = type(recommendation)(
                    status=recommendation.status,
                    criteria_passed=recommendation.criteria_passed,
                    annual_price_usd=recommendation.annual_price_usd,
                    pricing_tier=recommendation.pricing_tier,
                    reasons=recommendation.reasons,
                    evidence=dict(recommendation.evidence) | {"commercial_terms_locked": True},
                    methodology_version=recommendation.methodology_version,
                )

            await conn.execute(
                """insert into veto.pilot_commercial_recommendations(
                     workspace_id,source_window_days,status,criteria_passed,pricing_tier,annual_price_usd,
                     success_criteria,requested_scope,evidence,reasons,methodology_version,generated_at)
                   values($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11,now())
                   on conflict(workspace_id,source_window_days,methodology_version) do update set
                     generated_at=excluded.generated_at,status=excluded.status,criteria_passed=excluded.criteria_passed,
                     pricing_tier=excluded.pricing_tier,annual_price_usd=excluded.annual_price_usd,
                     success_criteria=excluded.success_criteria,requested_scope=excluded.requested_scope,
                     evidence=excluded.evidence,reasons=excluded.reasons""",
                workspace["workspace_id"],
                int(report["window_days"]),
                recommendation.status,
                recommendation.criteria_passed,
                recommendation.pricing_tier,
                recommendation.annual_price_usd,
                json.dumps(criteria_raw),
                json.dumps(scope),
                json.dumps(dict(recommendation.evidence)),
                json.dumps(list(recommendation.reasons)),
                recommendation.methodology_version,
            )
            written += 1
        return written


async def pilot_conversion_loop(pool: asyncpg.Pool, *, interval_seconds: int = 1800) -> None:
    while True:
        try:
            await recompute_pilot_conversions(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"pilot-conversion error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(interval_seconds)
