import hashlib
import unittest
from unittest.mock import patch

from veto_research import pdf_intelligence as pdf


def sample_pdf(texts):
    objects = [b'<< /Type /Catalog /Pages 2 0 R >>', b'', b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for text in texts:
        n = len(objects) + 1
        kids.append(f'{n} 0 R')
        stream = b'BT /F1 12 Tf 72 720 Td (' + text + b') Tj ET'
        objects += [f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {n+1} 0 R >>'.encode(),
                    f'<< /Length {len(stream)} >>\nstream\n'.encode()+stream+b'\nendstream']
    objects[1] = f'<< /Type /Pages /Kids [{" ".join(kids)}] /Count {len(kids)} >>'.encode()
    raw = b'%PDF-1.4\n'
    offsets = [0]
    for n, body in enumerate(objects, 1):
        offsets.append(len(raw))
        raw += f'{n} 0 obj\n'.encode()+body+b'\nendobj\n'
    start = len(raw)
    raw += f'xref\n0 {len(offsets)}\n0000000000 65535 f \n'.encode()
    raw += b''.join(f'{off:010d} 00000 n \n'.encode() for off in offsets[1:])
    return raw+f'trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n'.encode()


class PdfIntelligenceTests(unittest.TestCase):
    def test_invalid_input_and_missing_binary(self):
        for raw in [b'not a pdf', b'%PDF-'+b'x'*pdf.MAX_PDF, None]:
            with self.assertRaises(ValueError):
                pdf.extract_pdf_text(raw)
        with patch.object(pdf, 'available', return_value=False), self.assertRaisesRegex(ValueError, 'UNAVAILABLE'):
            pdf.extract_pdf_text(sample_pdf([b'Revenue 100 USD']))

    @unittest.skipUnless(pdf.available(), 'optional Poppler binary unavailable')
    def test_real_pdf_page_mapping_and_hashes(self):
        raw = sample_pdf([b'Revenue 100 USD', b'', b'Net income 20 USD'])
        r = pdf.extract_pdf_text(raw)
        self.assertEqual(r['sha256'], hashlib.sha256(raw).hexdigest())
        self.assertEqual([p['page'] for p in r['pages']], [1,2,3])
        self.assertIn('Revenue 100 USD', r['pages'][0]['text'])
        self.assertFalse(r['pages'][1]['text'].strip())
        self.assertIn('Net income 20 USD', r['pages'][2]['text'])
        self.assertEqual(r['facts'], [])
        self.assertFalse(r['authorizes_trade'])
        self.assertFalse(r['complete_document'])
        for p in r['pages']:
            self.assertEqual(p['text_sha256'], hashlib.sha256(p['text'].encode()).hexdigest())

    @unittest.skipUnless(pdf.available(), 'optional Poppler binary unavailable')
    def test_page_cap_empty_and_invalid_pdf(self):
        r = pdf.extract_pdf_text(sample_pdf([f'Page {i}'.encode() for i in range(1,18)]))
        self.assertEqual(len(r['pages']), 16)
        self.assertIn('Page 16', r['pages'][-1]['text'])
        self.assertFalse(r['complete_document'])
        self.assertEqual(pdf.extract_pdf_text(sample_pdf([b'']))['state'], 'NO_EXTRACTABLE_TEXT')
        with self.assertRaisesRegex(ValueError, 'EXTRACTION_FAILED'):
            pdf.extract_pdf_text(b'%PDF-1.4\ninvalid')

    def test_timeout_is_fail_closed(self):
        import subprocess
        with patch.object(pdf, 'available', return_value=True), patch.object(pdf.subprocess, 'run', side_effect=subprocess.TimeoutExpired('pdf',5)), self.assertRaisesRegex(ValueError, 'EXTRACTION_FAILED'):
            pdf.extract_pdf_text(sample_pdf([b'x']))
