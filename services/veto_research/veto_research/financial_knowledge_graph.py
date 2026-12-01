"""ADV-008A: bounded public evidence lineage graph; no causal inference."""
from . import hypothesis_book as hb, financial_reasoning as fr, challenge

VERSION = 'financial-knowledge-graph-v1'
MAX_ROWS = 48
CORE = ('kind', 'version', 'mode', 'decision', 'context', 'evidence', 'facts',
        'timeframe_alignment', 'hypothesis', 'market_regime')


def build(rows, as_of_ms, objects, *, verify=None):
    """Rows are server-resolved complete index records, with explicit symbol.

    The existing source verifier is mandatory in runtime; injection is for QA.
    No client inputs, owner data, graph persistence, or retrospectively published books.
    """
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'nodes': [], 'edges': [],
            'graph_hash': None, 'decision': 'WAIT', 'grants_execution_authority': False,
            'causal_claim': 'NOT_ESTABLISHED'}
    if not hb.stamp(as_of_ms) or not isinstance(rows, (list, tuple)) or len(rows) > MAX_ROWS:
        return base
    if not rows:
        return {**base, 'state': 'NO_INDEXED_ROWS'}
    if verify is None:
        from .contextual_agent import verify_observation as verify
    try:
        nodes, edges, seen, ids = {}, {}, set(), set()
        def node(key, kind, **data):
            item = {'id': key, 'kind': kind, **data}
            if key in nodes and nodes[key] != item:
                raise ValueError('conflicting node identity')
            nodes[key] = item
            return key
        def edge(left, right, kind, status, evidence, available):
            item = {'from': left, 'to': right, 'kind': kind, 'status': status,
                    'evidence_id': evidence, 'available_ms': available}
            edges[hb.digest(item)] = item
        for row in rows:
            symbol, t, available = row['symbol'], row['observed_ms'], row['available_ms']
            eid, artifact, raw = (row[k] for k in ('evidence_id', 'artifact_id', 'raw_sha256'))
            if (symbol not in hb.SYMBOLS or not hb.stamp(t) or not hb.stamp(available)
                    or t % hb.STEP or not t <= available <= as_of_ms
                    or not all(hb.identity(x) for x in (eid, artifact, raw))
                    or (symbol, t) in seen or eid in ids):
                return base
            seen.add((symbol,t)); ids.add(eid)
            record = verify(row, symbol, available, objects)
            if not record or record['artifact_id'] != artifact or record['available_ms'] != available:
                return base
            stored = record['brief']; b = {k: stored[k] for k in CORE}; e = b['evidence']
            if (b['kind'] != 'VETO_MARKET_BRIEF' or b['context']['instrument'] != symbol
                    or e['id'] != eid or e['raw_sha256'] != raw or e['observation_time_ms'] != t
                    or hb.digest({k:v for k,v in e.items() if k != 'id'}) != eid):
                return base
            assessment = challenge.evaluate(b)
            reason = fr.synthesize(b, available)
            asset = node('asset:binance_us:spot:'+symbol, 'INSTRUMENT', symbol=symbol, venue='binance_us', market='spot')
            observation = node('observation:'+eid, 'OBSERVATION', observed_ms=t, available_ms=available,
                               close=b['facts']['close'], direction_24h=assessment['primary_direction'])
            receipt = node('artifact:'+artifact, 'BRIEF_ARTIFACT', sha256=artifact)
            source = node('raw:'+raw, 'RAW_ARTIFACT', sha256=raw)
            edge(observation, asset, 'OBSERVES', 'REPLAY_DERIVED', eid, available)
            edge(observation, receipt, 'HAS_RECEIPT', 'INDEX_BOUND', eid, available)
            edge(receipt, source, 'DERIVED_FROM', 'REPLAY_DERIVED', eid, available)
            for code in reason['contradictions']:
                conflict = node('conflict:'+eid+':'+code, 'CONTRADICTION', code=code)
                edge(observation, conflict, 'RULE_DISAGREEMENT', 'DESCRIPTIVE_ONLY', eid, available)
            # A legacy receipt may be replayed but must not acquire a new historical book.
            if 'hypothesis_book' in stored:
                book = hb.build(b)
                if stored['hypothesis_book'] != book:
                    return base
                book_node = node('book:'+book['book_id'], 'HYPOTHESIS_BOOK', expires_ms=book['expires_ms'], status='UNPROVEN')
                edge(observation, book_node, 'PUBLISHED_HYPOTHESES', 'UNPROVEN', eid, available)
                for s in book['scenarios']:
                    sn = node('scenario:'+book['book_id']+':'+s['kind'], 'SCENARIO', scenario=s['kind'], status='UNPROVEN')
                    edge(book_node, sn, 'CONTAINS_ALTERNATIVE', 'UNPROVEN', eid, available)
        graph = {'nodes': [nodes[k] for k in sorted(nodes)],
                 'edges': [{'id': k, **edges[k]} for k in sorted(edges)]}
        return {**base, **graph, 'state': 'REPLAY_LINEAGE_ONLY', 'graph_hash': hb.digest(graph),
                'as_of_ms': as_of_ms, 'observations_reviewed': len(rows),
                'limitations': ['Relations represent lineage or rules, not causal impact.',
                                'Corpus completeness and source publication truth require independent verification.']}
    except (ValueError, TypeError, AttributeError, KeyError, ArithmeticError, OSError, RecursionError):
        return base
