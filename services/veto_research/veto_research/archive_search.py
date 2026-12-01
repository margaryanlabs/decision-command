"""ADV-007B: owner-scoped, publication-bounded archive reference retrieval."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import re
import unicodedata
from uuid import UUID
from .council_memory import verify_report

VERSION = 'archive-search-v1'
MAX_ROWS = 30
FAMILIES = ('MACRO', 'RATES', 'FX', 'SEC', 'CRYPTO', 'ENERGY', 'EQUITY')
ALIASES = {'выручка': 'revenue', 'долг': 'debt', 'нефть': 'oil', 'газ': 'gas',
           'инфляция': 'inflation', 'волатильность': 'volatility', 'биткоин': 'bitcoin',
           'ставки': 'rates', 'акции': 'equity'}


@dataclass(frozen=True, slots=True)
class ArchiveQuery:
    start: datetime
    cutoff: datetime
    text: str
    family: str | None = None
    limit: int = 10


def _aware(t):
    return isinstance(t, datetime) and t.utcoffset() is not None


def _tokens(text):
    if not isinstance(text, str) or len(text) > 512:
        raise ValueError('invalid searchable text')
    words = re.findall(r'[^\W_]+', unicodedata.normalize('NFKC', text).casefold())
    return {ALIASES.get(w, w) for w in words}


def _query(q):
    if (not isinstance(q, ArchiveQuery) or not _aware(q.start) or not _aware(q.cutoff)
            or not timedelta(0) <= q.cutoff-q.start <= timedelta(days=30)
            or q.family not in (None, *FAMILIES) or type(q.limit) is not int or not 1 <= q.limit <= 20
            or not isinstance(q.text, str) or len(q.text) > 160):
        raise ValueError('invalid archive query')
    terms = _tokens(q.text)
    if not 1 <= len(terms) <= 8:
        raise ValueError('one to eight query terms required')
    return terms


def _base(state):
    return {'version': VERSION, 'state': state, 'hits': [], 'matching_count': None,
            'decision': 'WAIT', 'grants_execution_authority': False, 'neural_retrieval': False}


def search(q, actor, rows):
    """Internal server records only; no public archive or source-truth claims."""
    terms = _query(q)
    base = _base('UNAVAILABLE')
    if not isinstance(actor, UUID) or not isinstance(rows, (list, tuple)) or len(rows) > MAX_ROWS:
        return base
    try:
        seen, hits = set(), []
        for row in rows:
            run = str(UUID(str(row['run_id'])))
            published = row['finished_at']
            if (UUID(str(row['actor'])) != actor or row['status'] != 'finished' or run in seen
                    or not _aware(published) or not q.start <= published <= q.cutoff):
                return base
            seen.add(run)
            report = verify_report(row, run)
            start, finish = (datetime.fromisoformat(report[k]) for k in ('started_at', 'finished_at'))
            if (report.get('schema') != 'veto-research-council/v1' or not _aware(start) or not _aware(finish)
                    or not start <= finish <= published or report['status'] not in ('COMPLETED', 'INCOMPLETE')
                    or not isinstance(report['observations'], list) or len(report['observations']) > 100):
                return base
            matches, obs_ids = [], set()
            for obs in report['observations']:
                oid = obs['id']
                if not isinstance(oid, str) or not re.fullmatch(r'[A-Z0-9_]{1,80}', oid) or oid in obs_ids:
                    return base
                obs_ids.add(oid)
                family = oid.split('_', 1)[0]
                if family not in FAMILIES or (q.family and family != q.family) or obs['status'] != 'OBSERVED':
                    continue
                exact = _tokens(oid)
                meta = _tokens(obs.get('source') or '') | _tokens(obs.get('detail') or '')
                if terms <= exact | meta:
                    matches.append((2*len(terms & exact)+len(terms-exact), oid))
            if matches:
                score = max(s for s, _ in matches)
                hits.append({'run_id': run, 'report_hash': row['report_hash'],
                             'published_at': published.astimezone(timezone.utc).isoformat(),
                             'report_status': report['status'], 'score': score,
                             'matched_observation_ids': sorted(oid for _, oid in matches),
                             'source_verification': 'ARCHIVE_HASH_ONLY'})
        # Stable sort avoids float timestamps and resolves exact ties by UUID.
        hits.sort(key=lambda h: h['run_id'])
        hits.sort(key=lambda h: h['published_at'], reverse=True)
        hits.sort(key=lambda h: h['score'], reverse=True)
        return {**base, 'state': 'MATCHES' if hits else 'NO_MATCHES_IN_SUPPLIED_ROWS',
                'matching_count': len(hits), 'rows_reviewed': len(rows), 'hits': hits[:q.limit],
                'truncated': len(hits)>q.limit, 'ranking': 'STRUCTURED_TERM_WEIGHT_THEN_PUBLICATION',
                'corpus_completeness_verified_here': False, 'source_truth_verified_here': False}
    except (ValueError, TypeError, AttributeError, KeyError, ArithmeticError, RecursionError):
        return base


def configured(q, session, actor):
    """Authenticated actor session required; read only this actor's finished reports."""
    _query(q)
    if not isinstance(actor, UUID):
        return _base('UNAVAILABLE')
    try:
        with session(actor) as conn:
            rows = conn.execute('''select actor,run_id,status,finished_at,report,report_hash
                from genesis.council_runs where actor=%s and status='finished'
                and finished_at between %s and %s order by finished_at desc,run_id limit %s''',
                (actor, q.start, q.cutoff, MAX_ROWS+1)).fetchall()
        return search(q, actor, rows)
    except Exception:
        return _base('UNAVAILABLE')
