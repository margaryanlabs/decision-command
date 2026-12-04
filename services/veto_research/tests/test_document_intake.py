import hashlib
import struct
import unittest
import zlib

from veto_research.document_intake import extract_financial_csv, inspect_png, MAX_CSV, PNG_SIGNATURE


def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))


def png(width=1, height=1, extra=b''):
    return (PNG_SIGNATURE + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0))
            + extra + chunk(b'IDAT', zlib.compress(b'\0\0\0\0')) + chunk(b'IEND', b''))


HEADER = b'metric,value,unit,period_end\n'


class DocumentIntakeTests(unittest.TestCase):
    def test_csv_exact_values_and_rows(self):
        raw = HEADER + b'REVENUE,1234567890123456.12345678,USD,2025-12-31\nNET_INCOME,-12.50,USD,2025-12-31\n'
        r = extract_financial_csv(raw)
        self.assertEqual(r['facts'][0]['value_decimal'], '1234567890123456.12345678')
        self.assertEqual(r['facts'][1]['source_row'], 3)
        self.assertEqual(r['sha256'], hashlib.sha256(raw).hexdigest())
        self.assertEqual(r['verification'], 'UNVERIFIED_CONTENT')
        self.assertFalse(r['authorizes_trade'])
        self.assertIsNone(r['instrument'])

    def test_csv_rejects_formula_wrong_unit_invalid_date_and_duplicate(self):
        for data in [b'REVENUE,=1+2,USD,2025-12-31', b'REVENUE,1,EUR,2025-12-31',
                     b'REVENUE,NaN,USD,2025-12-31', b'REVENUE,1,USD,2025-02-30',
                     b'CLOSE,0,USD,2025-12-31', b'REVENUE,1,USD,2025-12-31\nREVENUE,2,USD,2025-12-31']:
            with self.subTest(data=data), self.assertRaises(ValueError):
                extract_financial_csv(HEADER + data)

    def test_csv_limits_and_unknown_schema(self):
        for raw in [b'x' * (MAX_CSV + 1), b'\xff', b'not,a,template', HEADER,
                    HEADER + b'REVENUE,1,USD,2025-12-31\n' * 129]:
            with self.assertRaises(ValueError):
                extract_financial_csv(raw)

    def test_png_is_structure_only(self):
        raw = png()
        r = inspect_png(raw)
        self.assertEqual((r['width'], r['height']), (1, 1))
        self.assertEqual(r['sha256'], hashlib.sha256(raw).hexdigest())
        self.assertFalse(r['pixels_decoded'])
        self.assertEqual(r['facts'], [])
        self.assertEqual(r['state'], 'STRUCTURE_ONLY')

    def test_png_rejects_bad_crc_trailing_data_and_large_dimensions(self):
        raw = png()
        corrupt = bytearray(raw)
        corrupt[20] ^= 1
        for data in [bytes(corrupt), raw+b'extra', raw[:-1], png(4097,1), png(4096,4096),
                     png(extra=chunk(b'acTL', b'12345678')), png(extra=chunk(b'tEXt', b'private'))]:
            with self.assertRaises(ValueError):
                inspect_png(data)

    def test_png_does_not_claim_compressed_stream_validity(self):
        raw = PNG_SIGNATURE + chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 6, 0, 0, 0)) + chunk(b'IDAT', b'not-zlib') + chunk(b'IEND', b'')
        self.assertEqual(inspect_png(raw)['state'], 'STRUCTURE_ONLY')
