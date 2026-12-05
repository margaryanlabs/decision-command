import unittest
from copy import deepcopy
from test_dialogue import valid
from veto_research.dialogue import validate_reply
from veto_research.research_passport import build_manifest

SCOPE = {'symbol': 'SOLUSDT', 'interval': '1h', 'locale': 'en', 'mode': 'research'}
CUTOFF = 1800000000000


def report(locale='en'):
    scope = {**SCOPE, 'locale': locale}
    evidence = [{'tool': name, 'payload': {'state': 'UNAVAILABLE'}}
                for name in ('market', 'challenge', 'macro', 'memory')]
    manifest = build_manifest(evidence, scope, CUTOFF)
    label = 'Report evidence fingerprint: ' if locale == 'en' else 'Отпечаток данных отчёта: '
    answer = 'Research fixture\n\n' + label + manifest['evidence_fingerprint'] + ' · ' + manifest['status'] + '\n\nFinancial result'
    return dict(valid(), answer=answer, evidence=evidence, research=manifest)


class ReportIntegrityTests(unittest.TestCase):
    def test_valid_reports_in_both_languages(self):
        for locale in ('en', 'ru'):
            reply = report(locale)
            self.assertIs(validate_reply(reply), reply)

    def test_changed_evidence_or_manifest_is_rejected(self):
        for change in (lambda r: r['evidence'][0]['payload'].update(state='NO_VERIFIED_OBSERVATION'),
                       lambda r: r['research'].update(observed=4),
                       lambda r: r['research'].update(evidence_fingerprint='b'*64),
                       lambda r: r['research'].update(as_of_ms=CUTOFF+1),
                       lambda r: r['research'].update(symbol='BTCUSDT'),
                       lambda r: r['research'].update(locale='ru'),
                       lambda r: r['evidence'].reverse()):
            reply = report()
            change(reply)
            with self.subTest(reply=reply), self.assertRaises(ValueError):
                validate_reply(reply)

    def test_answer_marker_and_manifest_must_agree(self):
        for answer in ('No receipt', 'Report evidence fingerprint: ' + 'b'*64 + ' · PARTIAL_OR_UNAVAILABLE'):
            reply = dict(report(), answer=answer)
            with self.subTest(answer=answer), self.assertRaises(ValueError):
                validate_reply(reply)

    def test_invalid_research_objects_rejected(self):
        for manifest in (None, [], 'bad', {}):
            with self.subTest(manifest=manifest), self.assertRaises(ValueError):
                validate_reply(dict(report(), research=manifest))


class ExportIntegrityTests(unittest.TestCase):
    @staticmethod
    def document():
        reply = report()
        return {**{key: reply[key] for key in ('research', 'answer', 'evidence', 'decision',
                                              'quality_claim', 'grants_execution_authority')},
                'version': 'veto-deep-research-export-v1'}

    def test_existing_web_export_shape_and_mutation(self):
        from veto_research.research_passport import verify_export
        document = self.document()
        self.assertEqual(verify_export(document), document['research'])
        for change in (lambda d: d['evidence'][1]['payload'].update(state='NO_MEMORY'),
                       lambda d: d.update(grants_execution_authority=True),
                       lambda d: d.update(extra='unexpected'),
                       lambda d: d['research'].update(unavailable=0)):
            candidate = deepcopy(document)
            change(candidate)
            with self.assertRaises(ValueError):
                verify_export(candidate)

    def test_consistency_is_not_prose_authentication(self):
        from veto_research.research_passport import verify_export
        document = self.document()
        document['answer'] += '\nUnbound prose'
        self.assertEqual(verify_export(document), document['research'])

    def test_unavailable_payload_even_with_recomputed_hash_is_rejected(self):
        from veto_research.research_passport import verify_export
        document = self.document()
        document['evidence'][0]['payload']['facts'] = {'close': 100}
        manifest = build_manifest(document['evidence'], SCOPE, CUTOFF)
        document['answer'] = document['answer'].replace(document['research']['evidence_fingerprint'], manifest['evidence_fingerprint'])
        document['research'] = manifest
        with self.assertRaises(ValueError):
            verify_export(document)
