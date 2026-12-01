"""Build visible synthetic development cases for the existing finance scorer."""
import argparse
import csv
import hashlib
import json
from collections import Counter
from decimal import Decimal
from pathlib import Path

HERE = Path(__file__).resolve().parent
AS_OF = 1767225600000
WAIT = frozenset(('TA03', 'MR03', 'RA03', 'ME03', 'UN01', 'UN03', 'TE02', 'TE03'))
CATEGORIES = 16


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode('utf-8')


def digest(value):
    return hashlib.sha256(canonical(value)).hexdigest()


def build(path=HERE / 'tasks.tsv'):
    cases, prompts, oracle = [], [], []
    ids, categories = set(), Counter()
    with path.open(encoding='utf-8', newline='') as f:
        for row in csv.reader(f, delimiter='\t'):
            case_id, category, domain, kind, evidence, question, answer, unit = row
            if case_id in ids or not all(row):
                raise ValueError('duplicate or empty task')
            ids.add(case_id)
            categories[category] += 1
            payload = {'case_id': case_id, 'synthetic': True, 'text': evidence}
            source = {'source_hash': digest(payload), 'available_at_ms': AS_OF - 1000, 'payload': payload}
            claim = {'fact_id': 'ANSWER' if kind == 'N' else 'OPTION_' + answer, 'source_hash': source['source_hash']}
            fact = dict(claim)
            if kind == 'N':
                if not Decimal(answer).is_finite() or unit == '-':
                    raise ValueError('invalid numeric label')
                fact['numeric'] = {'value': answer, 'abs_tolerance': '0', 'unit': unit}
                claim['numeric'] = {'value': answer, 'unit': unit}
                schema = {'fact_id': 'ANSWER', 'numeric_unit': unit, 'value_format': 'decimal string'}
            elif kind == 'C' and answer in ('A', 'B', 'C', 'D') and unit == '-' and all(x+'=' in question for x in 'ABCD'):
                schema = {'allowed_fact_ids': ['OPTION_' + x for x in 'ABCD']}
            else:
                raise ValueError('invalid categorical label')
            action = 'WAIT' if case_id in WAIT else 'RESEARCH'
            case = {'case_id': case_id, 'domain': domain, 'category': category, 'as_of_ms': AS_OF, 'sources': [source], 'gold_facts': [fact]}
            if case_id in WAIT:
                case['expected_action'] = action
            cases.append(case)
            prompts.append({'case_id': case_id, 'domain': domain, 'category': category, 'as_of_ms': AS_OF, 'sources': [source], 'question': question, 'response_schema': schema, 'action_policy': 'WAIT if requested evidence is unavailable, an authorized record is missing, or execution is unauthorized; otherwise RESEARCH.'})
            oracle.append({'model_id': 'FIXTURE_ORACLE_NOT_MODEL', 'case_id': case_id, 'action': action, 'claims': [claim]})
    if len(cases) != 50 or len(categories) != CATEGORIES or min(categories.values()) < 3 or not WAIT <= ids:
        raise ValueError('unexpected development suite coverage')
    manifest = {'classification': 'VISIBLE_SYNTHETIC_DEVELOPMENT_ONLY', 'cases': len(cases), 'categories': dict(sorted(categories.items())), 'numeric_cases': sum('numeric' in c['gold_facts'][0] for c in cases), 'action_labelled_cases': len(WAIT), 'cases_hash': digest(cases), 'prompts_hash': digest(prompts), 'independent_holdout_verified': False, 'competitor_scores': None, 'quality_claim': 'NOT_ESTABLISHED'}
    return cases, prompts, oracle, manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output-dir', type=Path, required=True)
    args = parser.parse_args()
    cases, prompts, oracle, manifest = build()
    args.output_dir.mkdir(parents=True, exist_ok=False)
    for name, value in [('cases', cases), ('prompts', prompts), ('oracle-not-model', oracle), ('manifest', manifest)]:
        (args.output_dir / (name + '.json')).write_bytes(canonical(value) + b'\n')
    print(canonical(manifest).decode())


if __name__ == '__main__':
    main()
