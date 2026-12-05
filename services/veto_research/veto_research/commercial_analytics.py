"""Offline UHI analytics over validated server exports, never browser telemetry.

No network, payments, model calls, or event ingestion. A caller must establish
source completeness and verified provenance before using these summaries.
"""
from dataclasses import dataclass
from collections import defaultdict
from datetime import datetime, timezone, timedelta
import re

STAGES = ('registered', 'welcome_granted', 'first_research', 'paid_activated')
EVENTS = frozenset((*STAGES, 'research_completed', 'credits_80_percent',
                    'credits_low', 'credits_exhausted', 'welcome_expired',
                    'premium_requested', 'paid_renewed', 'payment_failed',
                    'paid_expired', 'paid_revoked'))
MODES = frozenset(('pulse', 'core', 'apex', 'sigma'))
HASH = re.compile(r'[0-9a-f]{64}')
MAX_ROWS = 100000


def utc(value):
    if not isinstance(value, datetime) or value.tzinfo is None or value.utcoffset() is None:
        raise ValueError('TIMEZONE_REQUIRED')
    return value.astimezone(timezone.utc)


def uint(value, max_value=10**12):
    if type(value) is not int or not 0 <= value <= max_value:
        raise ValueError('INVALID_INTEGER')
    return value


def opaque(value):
    if not isinstance(value, str) or not HASH.fullmatch(value):
        raise ValueError('INVALID_OPAQUE_ID')
    return value


@dataclass(frozen=True)
class Event:
    key: str
    actor: str
    kind: str
    occurred: datetime


def funnel(events, *, start, end, cutoff, complete):
    """Registration cohort; ordered milestones, not raw event counts.

    D7 retention means at least one completed research on UTC day 7 after
    registration; only mature cohort members are eligible. Not subscription retention.
    """
    start, end, cutoff = map(utc, (start, end, cutoff))
    if not start < end <= cutoff:
        raise ValueError('INVALID_WINDOW')
    if complete is not True:
        return None
    if len(events) > MAX_ROWS:
        raise ValueError('EXPORT_TOO_LARGE')
    seen = {}
    actors = defaultdict(list)
    for event in events:
        if not isinstance(event, Event) or event.kind not in EVENTS:
            raise ValueError('INVALID_EVENT')
        opaque(event.key); opaque(event.actor)
        when = utc(event.occurred)
        if when > cutoff:
            raise ValueError('EVENT_AFTER_CUTOFF')
        row = (event.actor, event.kind, when)
        if event.key in seen:
            if seen[event.key] != row:
                raise ValueError('EVENT_KEY_CONFLICT')
            continue
        seen[event.key] = row
        actors[event.actor].append((when, event.kind))
    counts = dict.fromkeys(STAGES, 0)
    mature = retained = 0
    for rows in actors.values():
        rows.sort()
        registrations = [t for t, k in rows if k == 'registered']
        if len(registrations) > 1:
            raise ValueError('MULTIPLE_REGISTRATIONS')
        if not registrations or not start <= registrations[0] < end:
            continue
        registered = registrations[0]
        counts['registered'] += 1
        after = registered
        for stage in STAGES[1:]:
            hits = [t for t, k in rows if k == stage and t >= after]
            if not hits:
                break
            counts[stage] += 1
            after = hits[0]
        day7 = registered.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=7)
        if cutoff >= day7 + timedelta(days=1):
            mature += 1
            if any(day7 <= t < day7 + timedelta(days=1) and k in ('first_research', 'research_completed') for t, k in rows):
                retained += 1
    return {'basis': 'registration_cohort', 'counts': counts,
            'ordered_paid_conversion': counts['paid_activated']/counts['registered'] if counts['registered'] else None,
            'd7_eligible': mature, 'd7_retained': retained,
            'd7_research_retention': retained/mature if mature else None}


@dataclass(frozen=True)
class Attempt:
    key: str
    mode: str
    cost_microusd: int | None
    latency_ms: int
    quality_passed: bool | None
    settled: bool


def percentile(values, pct):
    if not values:
        return None
    ordered = sorted(values)
    return ordered[(len(ordered)*pct+99)//100-1]


def calibration(attempts, *, complete, approved_budget_microusd, min_samples=30):
    """All attempted requests must be included; unsettled costs stay unknown."""
    budget = uint(approved_budget_microusd)
    minimum = uint(min_samples, 1000)
    if minimum == 0 or len(attempts) > 1000:
        raise ValueError('INVALID_CALIBRATION_SCOPE')
    if complete is not True:
        return None
    seen = set()
    groups = defaultdict(list)
    for a in attempts:
        if not isinstance(a, Attempt) or a.mode not in MODES or type(a.settled) is not bool:
            raise ValueError('INVALID_ATTEMPT')
        opaque(a.key)
        if a.key in seen:
            raise ValueError('DUPLICATE_ATTEMPT')
        seen.add(a.key)
        uint(a.latency_ms, 3600000)
        if a.quality_passed is not None and type(a.quality_passed) is not bool:
            raise ValueError('INVALID_QUALITY')
        if a.settled != (a.cost_microusd is not None):
            raise ValueError('INVALID_SETTLEMENT')
        if a.settled:
            uint(a.cost_microusd)
        groups[a.mode].append(a)
    total = sum(a.cost_microusd for a in attempts if a.settled)
    unresolved = sum(not a.settled for a in attempts)
    rows = {}
    for mode in sorted(MODES):
        items = groups[mode]
        costs = [a.cost_microusd for a in items if a.settled]
        reviewed = [a for a in items if a.quality_passed is not None]
        rows[mode] = {'attempted': len(items), 'settled': len(costs),
                      'reviewed': len(reviewed), 'quality_passed': sum(a.quality_passed for a in reviewed),
                      'p50_cost_microusd': percentile(costs, 50), 'p95_cost_microusd': percentile(costs, 95),
                      'p95_latency_ms': percentile([a.latency_ms for a in items], 95),
                      'sufficient_sample': len(items) >= minimum and len(items) == len(costs) == len(reviewed)}
    return {'attempted': len(attempts), 'confirmed_cost_microusd': total,
            'unresolved': unresolved, 'budget_microusd': budget,
            'budget_exceeded': total > budget,
            'remaining_microusd': None if unresolved else max(0, budget-total),
            'modes': rows, 'launch_approved': False}
