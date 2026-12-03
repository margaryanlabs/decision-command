import hashlib
import struct
import unittest
import zlib

from veto_research.document_intake import PNG_SIGNATURE
from veto_research.png_stream import validate_png_stream
from test_document_intake import chunk


def image(width, height, data, *, rgba=False, split=False):
    header = chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 6 if rgba else 2, 0, 0, 0))
    parts = [data[:len(data)//2], data[len(data)//2:]] if split else [data]
    return PNG_SIGNATURE + header + b''.join(chunk(b'IDAT', part) for part in parts) + chunk(b'IEND', b'')


class PngStreamTests(unittest.TestCase):
    def test_rgb_and_rgba_with_split_stream(self):
        for channels in (3, 4):
            raw = image(2, 3, zlib.compress((b'\x04' + bytes(2*channels))*3), rgba=channels==4, split=True)
            r = validate_png_stream(raw)
            self.assertEqual(r['inflated_bytes'], (1+2*channels)*3)
            self.assertEqual(r['channels'], channels)
            self.assertEqual(r['sha256'], hashlib.sha256(raw).hexdigest())
            self.assertEqual(r['facts'], [])
            self.assertFalse(r['pixels_decoded'])
            self.assertFalse(r['content_analyzed'])
            self.assertFalse(r['authorizes_trade'])

    def test_bad_zlib_truncation_and_trailing_stream(self):
        valid = zlib.compress(bytes(4))
        for data in [b'not zlib', valid[:-1], valid+b'x', valid+valid]:
            with self.assertRaises(ValueError):
                validate_png_stream(image(1, 1, data, split=True))

    def test_inflated_size_and_filter(self):
        for data in [bytes(3), bytes(5), bytes(1024*1024), b'\x05\0\0\0']:
            with self.assertRaises(ValueError):
                validate_png_stream(image(1, 1, zlib.compress(data)))

    def test_filter_alignment_across_output_blocks(self):
        stride = 1+300*3
        data = bytearray((b'\x04'+b'\xff'*(stride-1))*200)
        r = validate_png_stream(image(300, 200, zlib.compress(data)))
        self.assertEqual(r['inflated_bytes'], len(data))
        data[100*stride] = 5
        with self.assertRaisesRegex(ValueError, 'PNG_FILTER'):
            validate_png_stream(image(300, 200, zlib.compress(data)))

    def test_existing_envelope_validation_still_required(self):
        raw = image(1, 1, zlib.compress(bytes(4)))
        for bad in [raw[:-1], raw+b'x', image(4097, 1, zlib.compress(bytes(4)))]:
            with self.assertRaises(ValueError):
                validate_png_stream(bad)
