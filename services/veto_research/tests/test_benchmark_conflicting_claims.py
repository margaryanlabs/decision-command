import unittest
from copy import deepcopy
from veto_research.finance_benchmark import evaluate_finance_benchmark

SOURCE = 'a' * 64


def fixture():
    case = {'case_id': 'CPI_1', 'domain': 'MACRO', 'as_of_ms': 3000,
            'sources': [{'source_hash': SOURCE, 'available_at_ms': 1000}],
            'gold_facts': [{'fact_id': 'CPI', 'source_hash': SOURCE,
                            'numeric': {'value': '5.00', 'abs_tolerance': '0.01', 'unit': 'PCT'}}]}
    claim = {'fact_id': 'CPI', 'source_hash': SOURCE, 'numeric': {'value': '5.00', 'unit': 'PCT'}}
    output = {'model_id': 'MODEL_A', 'case_id': 'CPI_1', 'action': 'RESEARCH', 'claims': [claim]}
    return case, output


def metrics(case, output):
    return evaluate_finance_benchmark([case], [output])['models'][0]['metrics']


class ConflictingClaimTests(unittest.TestCase):
    def test_wrong_numeric_candidate_invalidates_fact_in_either_order(self):
        for wrong in ('4.00', '6.00'):
            for reverse in (False, True):
                case, output = fixture()
                bad = deepcopy(output['claims'][0])
                bad['numeric']['value'] = wrong
                output['claims'].append(bad)
                if reverse:
                    output['claims'].reverse()
                with self.subTest(wrong=wrong, reverse=reverse):
                    m = metrics(case, output)
                    self.assertEqual(m['numeric_fact_recall'], 0)
                    self.assertEqual(m['gold_fact_recall'], 0)
                    self.assertEqual(m['unsupported_claims'], 2)

    def test_incompatible_or_missing_numeric_payload_invalidates_fact(self):
        for numeric in (None, {'value': '5.00', 'unit': 'BPS'}, {'value': 'NaN', 'unit': 'PCT'}):
            case, output = fixture()
            output['claims'].append({**output['claims'][0], 'numeric': numeric})
            with self.subTest(numeric=numeric):
                self.assertEqual(metrics(case, output)['numeric_fact_recall'], 0)

    def test_compatible_duplicates_keep_recall_but_reduce_precision(self):
        case, output = fixture()
        second = deepcopy(output['claims'][0])
        second['numeric']['value'] = '5.01'
        output['claims'].append(second)
        m = metrics(case, output)
        self.assertEqual(m['numeric_fact_recall'], 1)
        self.assertEqual(m['grounded_claim_precision'], .5)
        self.assertEqual(m['unsupported_claims'], 1)

    def test_conflict_does_not_invalidate_other_gold_fact(self):
        case, output = fixture()
        case['gold_facts'].append({'fact_id': 'OTHER', 'source_hash': SOURCE})
        output['claims'].extend([{'fact_id': 'OTHER', 'source_hash': SOURCE},
                                 {**output['claims'][0], 'numeric': {'value': '9', 'unit': 'PCT'}}])
        m = metrics(case, output)
        self.assertEqual(m['gold_fact_recall'], .5)
        self.assertEqual(m['numeric_fact_recall'], 0)
        self.assertEqual(m['unsupported_claims'], 2)

    def test_wrong_source_is_penalized_without_poisoning_correct_pair(self):
        case, output = fixture()
        output['claims'].append({**output['claims'][0], 'source_hash': 'b' * 64})
        m = metrics(case, output)
        self.assertEqual(m['gold_fact_recall'], 1)
        self.assertEqual(m['grounded_claim_precision'], .5)

    def test_scoring_policy_is_disclosed(self):
        case, output = fixture()
        report = evaluate_finance_benchmark([case], [output])
        self.assertEqual(report['numeric_conflict_policy'], 'INVALIDATE_CONFLICTING_FACT_SOURCE_PAIR')
        self.assertEqual(report['quality_claim'], 'NOT_ESTABLISHED')
