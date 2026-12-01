"""ADV-007A: bounded, point-in-time search of replayed public market observations."""
import re
import unicodedata
from dataclasses import dataclass
from . import challenge, financial_reasoning as fr

VERSION = 'financial-search-v1'
MAX_ROWS = 200
MAX_WINDOW = 7 * 24 * fr.STEP
CORE = ('kind', 'version', 'mode', 'decision', 'context', 'evidence', 'facts',
        'timeframe_alignment', 'hypothesis', 'market_regime')
SYMBOLS = ('BTCUSDT', 'ETHUSDT', 'SOLUSDT')
ALIASES = {
    'conflict': 'CONFLICT', 'contradiction': 'CONFLICT', 'противоречие': 'CONFLICT',
    'противоречия': 'CONFLICT', 'alignment': 'ALIGNED', 'согласие': 'ALIGNED',
    'up': 'UP', 'bullish': 'UP', 'рост': 'UP', 'down': 'DOWN', 'bearish': 'DOWN',
    'падение': 'DOWN', 'flat': 'FLAT', 'нейтральный': 'FLAT',
    'hypothesis': 'HYPOTHESIS', 'гипотеза': 'HYPOTHESIS', 'гипотезы': 'HYPOTHESIS',
    'volatility': 'VOLATILITY', 'волатильность': 'VOLATILITY',
    'expanding': 'EXPANDING', 'расширение': 'EXPANDING',
    'contracting': 'CONTRACTING', 'сжатие': 'CONTRACTING',
    'regime': 'REGIME', 'режим': 'REGIME',
}
REGIMES = ('TREND_UP', 'TREND_DOWN', 'RANGE_LIKE', 'MIXED', 'FLAT')
VOL = ('EXPANDING', 'CONTRACTING', 'COMPARABLE', 'BASELINE_ZERO')


@dataclass(frozen=True, slots=True)
class SearchQuery:
    symbol: str
    start_ms: int
    as_of_ms: int
    text: str = ''
    direction: str | None = None
    regime: str | None = None
    contradiction: str | None = None
    limit: int = 20


def _query(q):
    if (not isinstance(q, SearchQuery) or q.symbol not in SYMBOLS
            or any(type(t) is not int for t in (q.start_ms, q.as_of_ms, q.limit))
            or not 10**12 <= q.start_ms <= q.as_of_ms <= 4102444800000
            or q.as_of_ms-q.start_ms > MAX_WINDOW or not 1 <= q.limit <= 30
            or q.direction not in (None, 'UP', 'DOWN', 'FLAT') or q.regime not in (None, *REGIMES)
            or q.contradiction not in (None, 'FOUR_HOUR_VS_DAILY', 'HOURLY_VS_DAILY', 'REGIME_VS_DAILY')
            or not isinstance(q.text, str) or len(q.text) > 160):
        raise ValueError('invalid search query')
    normalized = unicodedata.normalize('NFKC', q.text).casefold()
    tokens = re.findall(r'\w+', normalized)
    if len(tokens) > 8 or any(t not in ALIASES for t in tokens) or (normalized.strip() and not tokens):
        raise ValueError('unsupported search vocabulary')
    return frozenset(ALIASES[t] for t in tokens)


def search(q, rows, objects, *, verify=None):
    """Trusted index and authorized object reader required; no private archives.

    Rebuild every eligible market observation at its own publication cutoff.
    All query terms are mandatory; exact structured filters precede ranking.
    This is controlled vocabulary retrieval, not a neural embedding model.
    """
    terms = _query(q)
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'hits': [], 'matching_count': None,
            'decision': 'WAIT', 'grants_execution_authority': False, 'neural_retrieval': False}
    if not isinstance(rows, (list, tuple)) or len(rows) > MAX_ROWS:
        return base
    if verify is None:
        from .contextual_agent import verify_observation as verify
    try:
        ids, times, hits = set(), set(), []
        for row in rows:
            t, available = row['observed_ms'], row['available_ms']
            if (type(t) is not int or type(available) is not int or t % fr.STEP
                    or not q.start_ms <= t <= available <= q.as_of_ms
                    or not all(fr.identity(row[k]) for k in ('artifact_id', 'evidence_id', 'raw_sha256'))
                    or t in times or row['evidence_id'] in ids):
                return base
            times.add(t); ids.add(row['evidence_id'])
            record = verify(row, q.symbol, available, objects)
            if not record or record['available_ms'] != available or record['artifact_id'] != row['artifact_id']:
                return base
            b = {k: record['brief'][k] for k in CORE}
            e = b['evidence']
            if (b['context']['instrument'] != q.symbol or e['id'] != row['evidence_id']
                    or e['raw_sha256'] != row['raw_sha256'] or e['observation_time_ms'] != t):
                return base
            checked = challenge.evaluate(b)
            reasoning = fr.synthesize(b, available)
            d = checked['primary_direction']; regime = reasoning['facts'].get('regime')
            conflicts = reasoning['contradictions']
            vol = b['market_regime'].get('volatility_state') if regime else None
            tags = {'HYPOTHESIS', d}
            tags.add('CONFLICT' if conflicts else 'ALIGNED')
            if regime: tags.add('REGIME')
            if vol in VOL: tags.update(('VOLATILITY', vol))
            if ((q.direction is not None and d != q.direction)
                    or (q.regime is not None and regime != q.regime)
                    or (q.contradiction is not None and q.contradiction not in conflicts)
                    or not terms <= tags):
                continue
            hits.append({'evidence_id': e['id'], 'artifact_id': row['artifact_id'], 'raw_sha256': row['raw_sha256'],
                         'symbol': q.symbol, 'observed_ms': t, 'available_ms': available,
                         'direction_24h': d, 'regime': regime, 'volatility_state': vol if vol in VOL else None,
                         'contradictions': conflicts, 'hypothesis_status': 'UNPROVEN',
                         'matched_terms': sorted(terms), 'semantic_scope': 'DESCRIPTIVE_ONLY'})
        hits.sort(key=lambda h: (-h['observed_ms'], h['evidence_id']))
        return {**base, 'state': 'MATCHES' if hits else 'NO_MATCHES_IN_SUPPLIED_ROWS',
                'indexed_rows_reviewed': len(rows), 'matching_count': len(hits), 'hits': hits[:q.limit],
                'truncated': len(hits) > q.limit, 'as_of_ms': q.as_of_ms,
                'ranking': 'EXACT_FILTERS_THEN_RECENCY', 'corpus_completeness_verified_here': False}
    except (ValueError, TypeError, AttributeError, KeyError, ArithmeticError, OSError):
        return base


def configured(q, session, actor, *, store_factory=None):
    """Read bounded common evidence via existing server session, not private decisions."""
    import os
    _query(q)
    base = {'version': VERSION, 'state': 'NOT_CONFIGURED', 'hits': [], 'matching_count': None,
            'decision': 'WAIT', 'grants_execution_authority': False, 'neural_retrieval': False}
    if os.getenv('VETO_CONTINUOUS_MARKET_ENABLED') != 'true' or os.getenv('VETO_MARKET_BRIEF_SOURCE_APPROVED') != 'true':
        return base
    try:
        with session(actor) as conn:
            rows = conn.execute('''select observed_ms,artifact_id,evidence_id,raw_sha256,
                ceil(extract(epoch from finished_at)*1000)::bigint as available_ms
                from genesis.market_observations where symbol=%s and state='complete'
                and observed_ms between %s and %s and finished_at<=to_timestamp(%s/1000.0)
                order by observed_ms desc limit %s''',
                (q.symbol, q.start_ms, q.as_of_ms, q.as_of_ms, MAX_ROWS+1)).fetchall()
        if not rows or len(rows) > MAX_ROWS:
            return {**base, 'state': 'NO_INDEXED_ROWS' if not rows else 'UNAVAILABLE'}
        if store_factory is None:
            from .objects import configured_objects
            store_factory = configured_objects
        return search(q, rows, store_factory())
    except Exception:
        return {**base, 'state': 'UNAVAILABLE'}
