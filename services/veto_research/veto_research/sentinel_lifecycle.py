"""ADV-006B: read-only checkpoint transition and delivery candidate policy."""
from dataclasses import dataclass
from . import sentinel_intelligence as si
from .financial_reasoning import STEP, identity

VERSION = 'sentinel-lifecycle-v1'
MAX_DELIVERY_AGE_MS = 15 * 60 * 1000


@dataclass(frozen=True, slots=True)
class Checkpoint:
    symbol: str
    observed_ms: int
    evidence_id: str


def plan(previous, current, symbol, as_of_ms, objects, *, checkpoint=None, delivery_opt_in=False):
    """Trusted server checkpoint only. Caller must atomically persist checkpoint
    and journal/outbox before any delivery. This function never persists or sends.
    """
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'next_checkpoint': None,
            'events': [], 'delivery_candidates': [], 'notification_sent': False,
            'decision': 'WAIT', 'grants_execution_authority': False}
    try:
        if symbol not in ('BTCUSDT', 'ETHUSDT', 'SOLUSDT') or type(as_of_ms) is not int or not 10**12 <= as_of_ms <= 4102444800000:
            return base
        if type(delivery_opt_in) is not bool:
            return base
        if checkpoint is not None and (not isinstance(checkpoint, Checkpoint) or checkpoint.symbol != symbol
                or type(checkpoint.observed_ms) is not int or not 10**12 <= checkpoint.observed_ms <= as_of_ms
                or checkpoint.observed_ms % STEP or not identity(checkpoint.evidence_id)):
            return base
        if current is None:
            return {**base, 'state': 'MISSING_CURRENT'}
        new, eid = current['observed_ms'], current['evidence_id']
        if type(new) is not int or not identity(eid):
            return base
        if checkpoint is not None:
            if new < checkpoint.observed_ms:
                return {**base, 'state': 'CHECKPOINT_AHEAD'}
            if new == checkpoint.observed_ms:
                return {**base, 'state': 'ALREADY_PROCESSED' if eid == checkpoint.evidence_id else 'CHECKPOINT_CONFLICT'}
            if previous is None or previous['observed_ms'] != checkpoint.observed_ms or previous['evidence_id'] != checkpoint.evidence_id:
                return {**base, 'state': 'CHECKPOINT_GAP_OR_CONFLICT'}
        report = si.review_pair(previous, current, symbol, as_of_ms, objects)
        if report['state'] not in ('CHANGES_OBSERVED', 'NO_CHECKED_CHANGE'):
            return {**base, 'state': report['state']}
        if report['anchor_evidence_ids'] != [previous['evidence_id'], eid]:
            return base
        nxt = Checkpoint(symbol, new, eid)
        # Bootstrap consumes no historical event; no automatic backfill delivery.
        if checkpoint is None:
            return {**base, 'state': 'BASELINE_ONLY', 'next_checkpoint': nxt}
        events = []
        candidates = []
        for event in report['events']:
            kind = event['kind']
            priority = 'REVIEW_FIRST' if kind == 'PRIOR_CONDITION_OBSERVED' and event['after'] == 'INVALIDATED_AT_OBSERVATION' else 'CONTEXT'
            eligible = (delivery_opt_in and priority == 'REVIEW_FIRST'
                        and 0 <= as_of_ms-event['available_ms'] <= MAX_DELIVERY_AGE_MS
                        and 0 <= as_of_ms-event['observed_ms'] <= MAX_DELIVERY_AGE_MS)
            events.append({**event, 'priority': priority, 'delivery_policy': 'CANDIDATE' if eligible else 'JOURNAL_ONLY'})
            if eligible:
                candidates.append(event['event_id'])
        return {**base, 'state': 'TRANSITION_PLANNED', 'next_checkpoint': nxt,
                'events': events, 'delivery_candidates': candidates}
    except (ValueError, TypeError, AttributeError, KeyError, ArithmeticError, OSError):
        return base


def configured(session, actor, symbol, as_of_ms, *, checkpoint=None, delivery_opt_in=False, store_factory=None):
    """Read at most two completed rows under existing authorized session.
    No new worker, no DB write or provider request. Caller owns consent and CAS.
    """
    import os
    if symbol not in ('BTCUSDT', 'ETHUSDT', 'SOLUSDT') or type(as_of_ms) is not int or not 10**12 <= as_of_ms <= 4102444800000:
        raise ValueError('invalid scope')
    if os.getenv('VETO_CONTINUOUS_MARKET_ENABLED') != 'true' or os.getenv('VETO_MARKET_BRIEF_SOURCE_APPROVED') != 'true':
        return {'version': VERSION, 'state': 'NOT_CONFIGURED', 'next_checkpoint': None,
                'events': [], 'delivery_candidates': [], 'notification_sent': False,
                'decision': 'WAIT', 'grants_execution_authority': False}
    try:
        with session(actor) as conn:
            rows = conn.execute('''select observed_ms,artifact_id,evidence_id,raw_sha256,
                ceil(extract(epoch from finished_at)*1000)::bigint as available_ms
                from genesis.market_observations where symbol=%s and state='complete'
                and finished_at<=to_timestamp(%s/1000.0) order by observed_ms desc limit 2''',
                (symbol, as_of_ms)).fetchall()
        if len(rows) != 2:
            return plan(None, None, symbol, as_of_ms, None, checkpoint=checkpoint)
        if store_factory is None:
            from .objects import configured_objects
            store_factory = configured_objects
        return plan(rows[1], rows[0], symbol, as_of_ms, store_factory(),
                    checkpoint=checkpoint, delivery_opt_in=delivery_opt_in)
    except Exception:
        return {'version': VERSION, 'state': 'UNAVAILABLE', 'next_checkpoint': None,
                'events': [], 'delivery_candidates': [], 'notification_sent': False,
                'decision': 'WAIT', 'grants_execution_authority': False}
