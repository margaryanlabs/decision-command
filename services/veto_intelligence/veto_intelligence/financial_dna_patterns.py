"""ADV-005B: within-owner matched-day contrasts; descriptive, not causal."""
from collections import defaultdict
from datetime import timezone
from statistics import mean
from . import financial_dna as dna

VERSION = 'financial-dna-patterns-v1'
CONTRASTS = ('LEVERAGE:GE3X', 'AFTER_LOSS_STREAK_GE2', 'PLANNED_RISK_GE2PCT')
MIN_MATCHED_DAYS = 20
MIN_WEEKS = 6


def _contrast(rows, key):
    days = defaultdict(lambda: [[], []])
    for row in rows:
        o = row.observation
        ctx = dna.PersonalRiskContext(o.leverage, o.planned_risk_pct, o.pretrade_drawdown_pct,
                                     o.prior_win_streak, o.prior_loss_streak, o.market_regime, o.strategy_tag)
        day = row.decision_at.astimezone(timezone.utc).date()
        group = int(key in dna.behavioral_segment_keys(ctx))
        days[day][group].append(o.realized_r)
    pairs = {d: g for d, g in sorted(days.items()) if all(g)}
    n0 = sum(len(g[0]) for g in pairs.values())
    n1 = sum(len(g[1]) for g in pairs.values())
    by_week = defaultdict(list)
    for day, (control, exposed) in pairs.items():
        iso = day.isocalendar()
        by_week[(iso.year, iso.week)].append(mean(exposed) - mean(control))
    out = {'contrast': key, 'state': 'INSUFFICIENT_MATCHED_SAMPLE', 'matched_days': len(pairs),
           'excluded_unmatched_days': len(days)-len(pairs), 'matched_weeks': len(by_week),
           'exposed_n': n1, 'comparison_n': n0, 'mean_daily_difference_r': None,
           'leave_one_week_out_range_r': None}
    if min(n0, n1) < dna.MIN_SAMPLE or len(pairs) < MIN_MATCHED_DAYS or len(by_week) < MIN_WEEKS:
        return out
    values = [v for week in by_week.values() for v in week]
    sensitivity = [mean(v for w, group in by_week.items() if w != omitted for v in group)
                   for omitted in by_week]
    return {**out, 'state': 'DESCRIPTIVE_ONLY', 'mean_daily_difference_r': round(mean(values), 6),
            'leave_one_week_out_range_r': [round(min(sensitivity), 6), round(max(sensitivity), 6)]}


def review_patterns(*, principal_id, account_id, now, load_consent, load):
    """Re-read current consent before returning; trusted server callbacks required.

    This is not atomic revocation, authentication, RLS or verified source lineage.
    No raw observations are returned or retained by this adapter.
    """
    base = {'version': VERSION, 'state': 'CONSENT_UNAVAILABLE', 'patterns': None,
            'training_performed': False, 'decision': 'WAIT', 'grants_execution_authority': False}
    if (not isinstance(principal_id, str) or not principal_id or not isinstance(account_id, str)
            or not account_id or not dna._aware(now)):
        return base
    try:
        consent = load_consent(principal_id, account_id)
        captured = []
        def capture(*args):
            rows = load(*args)
            if isinstance(rows, (list, tuple)) and len(rows) <= dna.MAX_ROWS:
                rows = tuple(rows)
                captured.extend(rows)
            return rows
        checked = dna.review(consent, principal_id=principal_id, account_id=account_id, now=now, load=capture)
        if checked['state'] == 'CONSENT_UNAVAILABLE':
            return base
        if checked['state'] == 'DATA_UNAVAILABLE':
            return {**base, 'state': 'DATA_UNAVAILABLE'}
        if len(captured) != checked['sample_size']:
            return {**base, 'state': 'DATA_UNAVAILABLE'}
        patterns = [_contrast(captured, key) for key in CONTRASTS]
        # A changed/revoked consent suppresses the result even after the read.
        if load_consent(principal_id, account_id) != consent:
            return base
        return {**base, 'state': 'DESCRIPTIVE_ONLY' if any(p['state']=='DESCRIPTIVE_ONLY' for p in patterns)
                else 'INSUFFICIENT_MATCHED_SAMPLE', 'patterns': patterns,
                'limitations': ['Equal weight per matched UTC day; different estimand from trade-weighted mean.',
                                'Leave-one-ISO-week-out sensitivity range, not a confidence interval.',
                                'Unmeasured confounding and serial dependence remain; no causal, predictive or risk-policy claim.']}
    except Exception:
        return {**base, 'state': 'DATA_UNAVAILABLE'}
