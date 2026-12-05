import struct
import unittest
import zlib
from veto_research.document_intake import extract_financial_csv, inspect_png, PNG_SIGNATURE

HEADER = 'metric,value,unit,period_end'
ROW = 'REVENUE,1,USD,2025-12-31'


def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))


def png(*chunks):
    return (PNG_SIGNATURE + chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 2, 0, 0, 0))
            + b''.join(chunks) + chunk(b'IEND', b''))


IDAT = chunk(b'IDAT', zlib.compress(b'\0\0\0\0'))


class DocumentBoundaryTests(unittest.TestCase):
    def test_nonstandard_line_breaks_cannot_forge_source_rows(self):
        for sep in ('\r', '\x85', '\u2028', '\u2029'):
            with self.subTest(sep=repr(sep)), self.assertRaises(ValueError):
                extract_financial_csv((HEADER + sep + ROW).encode())

    def test_standard_line_breaks_preserve_exact_row_provenance(self):
        for sep in ('\n', '\r\n'):
            r = extract_financial_csv(('\ufeff' + HEADER + sep + ROW + sep).encode())
            self.assertEqual(r['facts'][0]['source_row'], 2)
            self.assertEqual(r['verification'], 'UNVERIFIED_CONTENT')

    def test_ancillary_chunk_envelope_rejects_invalid_lengths_and_values(self):
        for kind, data in ((b'sRGB', b''), (b'sRGB', b'\x04'), (b'gAMA', b'\0'*4),
                           (b'gAMA', b'\x01'), (b'cHRM', b'\0'*31),
                           (b'pHYs', b'\0'*8), (b'pHYs', b'\0'*8+b'\x02')):
            with self.subTest(kind=kind, data=data), self.assertRaises(ValueError):
                inspect_png(png(chunk(kind, data), IDAT))

    def test_empty_idat_still_starts_the_data_sequence(self):
        with self.assertRaises(ValueError):
            inspect_png(png(chunk(b'IDAT', b''), chunk(b'sRGB', b'\0'), IDAT))
        self.assertEqual(inspect_png(png(chunk(b'IDAT', b''), IDAT))['state'], 'STRUCTURE_ONLY')

    def test_valid_metadata_still_does_not_claim_pixel_verification(self):
        r = inspect_png(png(chunk(b'sRGB', b'\0'), chunk(b'gAMA', struct.pack('>I', 45455)),
                            chunk(b'pHYs', struct.pack('>IIB', 1000, 1000, 1)), IDAT))
        self.assertEqual(r['facts'], [])
        self.assertFalse(r['pixels_decoded'])
        self.assertEqual(r['verification'], 'UNVERIFIED_CONTENT')
