import hashlib
import unittest

from veto_research import pdf_intelligence as pdf
from veto_research.pdf_financial_candidates import project_candidates, extract_pdf_candidates
from test_pdf_intelligence import sample_pdf


def receipt(*texts):
    return {'version': 'pdf-text-intelligence-v1', 'sha256': 'a'*64, 'bytes': 100,
            'source': 'USER_SUPPLIED', 'verification': 'UNVERIFIED_CONTENT', 'archive_state': 'NOT_PERSISTED',
            'complete_document': False, 'ocr': False, 'facts': [], 'authorizes_trade': False,
            'page_limit': 16, 'pages': [{'page': i, 'text': t, 'text_sha256': hashlib.sha256(t.encode()).hexdigest()}
                                        for i, t in enumerate(texts, 1)]}


class PdfCandidatesTests(unittest.TestCase):
    def test_explicit_currency_scale_period_and_provenance(self):
        line = 'Revenue: USD 1,234.56789012 million; year ended 2025-12-31'
        r = project_candidates(receipt('', 'Heading\n'+line, 'Diluted EPS: EUR -0.12 per share; quarter ended 2025-09-30'))
        a, b = r['candidates']
        self.assertEqual((a['value_decimal'], a['page'], a['line'], a['excerpt']), ('1234567890.12000000', 2, 2, line))
        self.assertEqual((b['unit'], b['period_kind']), ('EUR_PER_SHARE', 'QUARTER'))
        self.assertEqual(r['facts'], [])
        self.assertFalse(r['authorizes_trade'])
        self.assertIsNone(r['instrument'])

    def test_ambiguous_missing_scale_invalid_date_and_adjusted_rows_not_inferred(self):
        lines = ['Revenue 100 200', 'Revenue: USD 100; year ended 2025-12-31',
                 'Revenue: $ 100 units; year ended 2025-12-31', 'Revenue: USD 100 units; year ended 2025-02-30',
                 'Adjusted Net income: USD 100 units; year ended 2025-12-31',
                 'Diluted EPS: USD 100 million; year ended 2025-12-31',
                 'Revenue: USD 1,00 units; year ended 2025-12-31',
                 'Forecast Revenue: USD 100 units; year ended 2025-12-31']
        self.assertEqual(project_candidates(receipt('\n'.join(lines)))['candidates'], [])

    def test_conflicting_values_or_currencies_excluded_not_resolved(self):
        a = 'Revenue: USD 10 million; year ended 2025-12-31'
        for b in ['Revenue: USD 11 million; year ended 2025-12-31', 'Revenue: EUR 10 million; year ended 2025-12-31']:
            r = project_candidates(receipt(a, b))
            self.assertEqual(r['candidates'], [])
            self.assertEqual(r['ambiguous_scopes'][0]['locations'], [{'page': 1, 'line': 1}, {'page': 2, 'line': 1}])
        self.assertEqual(len(project_candidates(receipt(a, a))['candidates']), 2)

    def test_different_periods_not_merged_and_no_issuer_inference(self):
        r = project_candidates(receipt('Net income: USD -12 units; year ended 2025-12-31\nNet income: USD 2 units; quarter ended 2025-12-31'))
        self.assertEqual([c['value_decimal'] for c in r['candidates']], ['-12', '2'])
        self.assertEqual(r['ambiguous_scopes'], [])

    def test_receipt_integrity_and_limits(self):
        r = receipt('text')
        for bad in [{**r, 'authorizes_trade': True}, {**r, 'pages': [{**r['pages'][0], 'page': 2}]},
                    {**r, 'pages': [{**r['pages'][0], 'text': 'changed'}]}, receipt('a'*262145),
                    receipt(*(['']*17)), receipt('\n'.join(['Revenue: USD 1 units; year ended 2025-12-31']*65))]:
            with self.assertRaises(ValueError):
                project_candidates(bad)

    @unittest.skipUnless(pdf.available(), 'optional Poppler binary unavailable')
    def test_real_pdf_pipeline(self):
        raw = sample_pdf([b'', b'Free cash flow: USD 2.5 million; year ended 2025-12-31'])
        r = extract_pdf_candidates(raw)
        self.assertEqual(r['sha256'], hashlib.sha256(raw).hexdigest())
        self.assertEqual(r['candidates'][0]['page'], 2)
        self.assertEqual(r['candidates'][0]['value_decimal'], '2500000.0')
