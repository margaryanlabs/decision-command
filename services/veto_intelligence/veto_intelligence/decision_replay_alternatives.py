"""ADV-004C: frozen reference-return alternatives, never executable trades."""
from dataclasses import dataclass
from datetime import datetime
from hashlib import sha256
import json
from math import isfinite

from .decision_replay_guard import _hash, _unique
from .decision_replay_outcome import review as review_endpoint
from .edge_accounting import EdgeAccountingInput, account_realized_edge

VERSION = "decision-replay-alternatives-v1"


@dataclass(frozen=True, slots=True)
class PlanReference:
    artifact_sha256: str
    committed_at: datetime


def compare(decision, manifest, plan_bytes, plan_ref, *, review_at, read_artifact, outcome_ref=None):
    """Trusted server references only; declared commitment is not proof of publication.

    Same reference close and horizon for all three controls. WAIT is zero new
    exposure, not the return of an existing portfolio. SHORT is a signed price
    benchmark, not a feasible spot short. No sizing, path, fills or ranking.
    """
    base = {"version": VERSION, "state": "PLAN_UNAVAILABLE", "replay": None,
            "alternatives": None, "decision_quality": "NOT_ASSESSED",
            "prospective_commitment_verified_here": False, "decision": "WAIT",
            "grants_execution_authority": False}
    try:
        if (not isinstance(plan_ref, PlanReference) or not _hash(plan_ref.artifact_sha256)
                or not isinstance(plan_bytes, bytes) or not 1 <= len(plan_bytes) <= 4096
                or sha256(plan_bytes).hexdigest() != plan_ref.artifact_sha256
                or not isinstance(plan_ref.committed_at, datetime) or plan_ref.committed_at.utcoffset() is None
                or decision.created_at.utcoffset() is None or plan_ref.committed_at > decision.created_at):
            return base
        p = json.loads(plan_bytes.decode('utf-8'), object_pairs_hook=_unique)
        if (not isinstance(p, dict) or set(p) != {'version', 'decision_id', 'decision_version', 'manifest_sha256', 'horizon', 'costs_bps'}
                or p['version'] != 'reference-alternatives-plan-v1' or p['decision_id'] != decision.decision_id
                or type(p['decision_version']) is not int or p['decision_version'] != decision.decision_version
                or p['manifest_sha256'] != decision.feature_snapshot_reference or p['horizon'] != decision.horizon
                or not isinstance(p['costs_bps'], dict) or set(p['costs_bps']) != {'LONG', 'SHORT'}):
            return base
        for cost in p['costs_bps'].values():
            if cost is not None and (type(cost) not in (int, float) or not isfinite(cost) or not 0 <= cost <= 10000):
                return base
        replay = review_endpoint(decision, manifest, review_at=review_at, read_artifact=read_artifact, outcome_ref=outcome_ref)
        result = {**base, 'state': 'OUTCOME_UNAVAILABLE', 'replay': replay, 'plan_sha256': plan_ref.artifact_sha256}
        if replay['outcome_state'] != 'ENDPOINT_OBSERVED':
            return result
        move = replay['outcome']['market_move_bps']
        rows = []
        for label, sign in (('LONG', 1), ('SHORT', -1)):
            gross = sign * move
            cost = p['costs_bps'][label]
            # Reuse the existing subtraction contract for assumed economics only.
            net = account_realized_edge(EdgeAccountingInput(gross, cost, None, None, 1.0)).predicted_net_edge_bps
            rows.append({'control': label, 'gross_reference_bps': gross, 'assumed_cost_bps': cost,
                         'conditional_net_bps': net, 'actual_pnl': None, 'execution_feasibility': 'NOT_ASSESSED'})
        rows.append({'control': 'WAIT', 'gross_reference_bps': 0, 'assumed_cost_bps': 0,
                     'conditional_net_bps': 0, 'actual_pnl': None, 'execution_feasibility': 'NOT_APPLICABLE'})
        return {**result, 'state': 'REFERENCE_COMPARISON_ONLY', 'alternatives': rows,
                'limitations': ['No new exposure for WAIT; existing holdings ignored.',
                                'SHORT is an abstract signed benchmark, not spot borrow availability.',
                                'Costs are frozen assumptions, not measured fees or funding.',
                                'No causal or decision-quality inference from one endpoint.']}
    except (ValueError, KeyError, TypeError, AttributeError, ArithmeticError, OSError, RecursionError):
        return base
