"""ADV-008B: bounded navigation and separate scenario replay over verified lineage."""
from . import financial_knowledge_graph as kg, hypothesis_book as hb
from .hypothesis_archive import replay_receipt

VERSION = 'knowledge-navigation-v1'
MAX_NODES = 60


def explore(rows, origin_evidence_id, as_of_ms, objects, *, depth=2, verify=None):
    """Server-only index records; outcome is a separate retrospective projection."""
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'nodes': [], 'edges': [],
            'outcome': None, 'decision': 'WAIT', 'grants_execution_authority': False,
            'causal_claim': 'NOT_ESTABLISHED'}
    if not hb.identity(origin_evidence_id) or type(depth) is not int or not 1 <= depth <= 3:
        return base
    if verify is None:
        from .contextual_agent import verify_observation as verify
    captured = {}
    def capture(row, symbol, cutoff, store):
        record = verify(row, symbol, cutoff, store)
        captured[row['evidence_id']] = record
        return record
    try:
        graph = kg.build(rows, as_of_ms, objects, verify=capture)
        if graph['state'] != 'REPLAY_LINEAGE_ONLY':
            return base
        root = 'observation:'+origin_evidence_id
        nodes = {n['id']: n for n in graph['nodes']}
        if root not in nodes:
            return {**base, 'state': 'ORIGIN_NOT_FOUND'}
        visited, frontier = {root}, {root}
        truncated = False
        for _ in range(depth):
            adjacent = set()
            for e in graph['edges']:
                if e['from'] in frontier: adjacent.add(e['to'])
                if e['to'] in frontier: adjacent.add(e['from'])
            fresh = sorted(adjacent-visited)
            remaining = MAX_NODES-len(visited)
            truncated |= len(fresh)>remaining
            frontier = set(fresh[:remaining]); visited.update(frontier)
            if not frontier: break
        sub = {'nodes': [nodes[k] for k in sorted(visited)],
               'edges': [e for e in graph['edges'] if e['from'] in visited and e['to'] in visited]}
        original = captured[origin_evidence_id]['brief']
        book = original.get('hypothesis_book')
        result = {**base, **sub, 'state': 'NAVIGATED', 'origin_evidence_id': origin_evidence_id,
                  'source_graph_hash': graph['graph_hash'], 'subgraph_hash': hb.digest(sub),
                  'as_of_ms': as_of_ms, 'depth': depth, 'truncated': truncated,
                  'outcome_state': 'NO_PUBLISHED_BOOK'}
        if book is None:
            return result
        published = captured[origin_evidence_id]['available_ms']
        path = []
        outcome = hb.evaluate_path(book, path, published_ms=published, as_of_ms=as_of_ms)
        candidates = sorted((r for r in rows if r['symbol']==book['scope']['instrument']
                             and book['origin_ms']<r['observed_ms']<=book['expires_ms']),
                            key=lambda r:r['observed_ms'])
        for row in candidates:
            if outcome['state'] != 'PENDING': break
            record = captured[row['evidence_id']]; b = record['brief']
            path.append({'scope': b['context'], 'observed_ms': row['observed_ms'],
                         'available_ms': record['available_ms'], 'close': b['facts']['close'],
                         'evidence_id': row['evidence_id']})
            outcome = hb.evaluate_path(book, path, published_ms=published, as_of_ms=as_of_ms)
        receipt = replay_receipt(book, path, outcome, published, as_of_ms)
        # Never relabel original nodes or infer trading profit from a scenario.
        relation = None
        if outcome['state'] == 'RESOLVED':
            relation = {'from': 'scenario:'+book['book_id']+':'+outcome['winner'],
                        'to': 'observation:'+outcome['evaluated_evidence_id'],
                        'kind': 'OBSERVED_SCENARIO_OUTCOME', 'status': 'RULE_OUTCOME_ONLY',
                        'available_ms': max([published]+[p['available_ms'] for p in path]),
                        'path_fingerprint': receipt['path_fingerprint']}
        return {**result, 'outcome_state': outcome['state'], 'outcome': receipt,
                'outcome_relation': relation, 'outcome_relation_in_source_graph': False}
    except (ValueError, TypeError, AttributeError, KeyError, ArithmeticError, OSError, RecursionError):
        return base
