"""ADV-005A: private, consent-gated descriptive review; no behavioral diagnosis."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from math import isfinite
from .personal_edge import BehavioralObservation, PersonalRiskContext, behavioral_segment_keys, summarize_segment

VERSION = 'financial-dna-v1'
SCOPE = 'PRIVATE_DESCRIPTIVE_REVIEW'
MIN_SAMPLE = 30
MIN_DAYS = 10
MAX_ROWS = 500
SEGMENTS = ('ALL', 'LEVERAGE:LT1X', 'LEVERAGE:1_2X', 'LEVERAGE:2_3X', 'LEVERAGE:GE3X',
            'AFTER_LOSS_STREAK_GE2', 'AFTER_WIN_STREAK_GE3', 'PLANNED_RISK_GE2PCT')


@dataclass(frozen=True, slots=True)
class ReviewConsent:
    owner_id: str
    account_id: str
    scope: str
    granted_at: datetime
    expires_at: datetime
    revoked: bool


@dataclass(frozen=True, slots=True)
class ClosedObservation:
    observation: BehavioralObservation
    decision_at: datetime
    outcome_at: datetime
    available_at: datetime
    outcome_verified: bool


def _aware(t):
    return isinstance(t, datetime) and t.utcoffset() is not None


def _num(v, low, high):
    return type(v) in (int, float) and isfinite(v) and low <= v <= high


def review(consent, *, principal_id, account_id, now, load):
    """Authenticated server must resolve current consent and bounded complete rows.

    load(owner, account, start, cutoff, limit) must read only that account's
    authorized verified outcomes. Consent object is not authentication or RLS.
    No caching, training, sharing, recommendation or execution authority.
    """
    base = {'version': VERSION, 'state': 'CONSENT_UNAVAILABLE', 'segments': None,
            'sample_size': None, 'training_performed': False, 'decision': 'WAIT',
            'grants_execution_authority': False}
    if (not isinstance(consent, ReviewConsent) or not isinstance(principal_id, str) or not principal_id
            or not isinstance(account_id, str) or not account_id or consent.owner_id != principal_id
            or consent.account_id != account_id or consent.scope != SCOPE or consent.revoked is not False
            or not all(_aware(t) for t in (now, consent.granted_at, consent.expires_at))
            or not consent.granted_at <= now < consent.expires_at):
        return base
    unavailable = {**base, 'state': 'DATA_UNAVAILABLE'}
    try:
        start = max(consent.granted_at, now - timedelta(days=90))
        rows = load(principal_id, account_id, start, now, MAX_ROWS + 1)
        if not isinstance(rows, (tuple, list)) or len(rows) > MAX_ROWS:
            return unavailable
        buckets = {k: [] for k in SEGMENTS}
        seen = set()
        for row in rows:
            if not isinstance(row, ClosedObservation) or row.outcome_verified is not True:
                return unavailable
            o = row.observation
            if (not isinstance(o, BehavioralObservation) or o.user_id != principal_id or o.account_id != account_id
                    or not isinstance(o.decision_id, str) or not o.decision_id or o.decision_id in seen
                    or not all(_aware(t) for t in (row.decision_at, row.outcome_at, row.available_at))
                    or not start <= row.decision_at < row.outcome_at <= row.available_at <= now
                    or not all(isinstance(v, str) for v in (o.market_regime, o.strategy_tag))
                    or not _num(o.leverage, 0.000001, 100) or not _num(o.planned_risk_pct, 0, 100)
                    or not _num(o.pretrade_drawdown_pct, -100, 0) or not _num(o.realized_r, -1e6, 1e6)
                    or not _num(o.net_return_bps, -1e8, 1e8)
                    or any(type(v) is not int or not 0 <= v <= 10000 for v in (o.prior_win_streak, o.prior_loss_streak))
                    or o.prior_win_streak * o.prior_loss_streak != 0):
                return unavailable
            seen.add(o.decision_id)
            ctx = PersonalRiskContext(o.leverage, o.planned_risk_pct, o.pretrade_drawdown_pct,
                                      o.prior_win_streak, o.prior_loss_streak, o.market_regime, o.strategy_tag)
            for key in ('ALL', *behavioral_segment_keys(ctx)):
                if key in buckets:
                    buckets[key].append(row)
        segments = []
        for key, sample in buckets.items():
            days = len({r.decision_at.astimezone(timezone.utc).date() for r in sample})
            sufficient = len(sample) >= MIN_SAMPLE and days >= MIN_DAYS
            perf = summarize_segment(key, (r.observation for r in sample)) if sufficient else None
            segments.append({'segment': key, 'n': len(sample), 'utc_days': days,
                             'state': 'DESCRIPTIVE_ONLY' if sufficient else 'INSUFFICIENT_SAMPLE',
                             'positive_r_share': perf.win_rate if perf else None,
                             'mean_realized_r': perf.expectancy_r if perf else None,
                             'mean_net_return_bps': perf.mean_return_bps if perf else None})
        return {**base, 'state': segments[0]['state'], 'sample_size': len(rows), 'segments': segments,
                'method': 'personal-edge-v1', 'window_start': start.isoformat(), 'window_end': now.isoformat(),
                'limitations': ['Overlapping segments and dependent trades; no causal inference or prediction.',
                                'Sample thresholds are research policy, not statistical significance.',
                                'Only post-consent decisions; completeness and source truth require server verification.']}
    except (ValueError, TypeError, AttributeError, ArithmeticError, KeyError, OSError):
        return unavailable
