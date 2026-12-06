"""Bounded validation of the existing restricted PNG screenshot subset.
Checks inflated scanline structure, not image semantics or source authenticity.
"""
import struct
import zlib

from .document_intake import inspect_png

_BLOCK = 64 * 1024


def validate_png_stream(raw):
    receipt = inspect_png(raw)
    # inspect_png admits only 8-bit non-interlaced RGB/RGBA.
    channels = 3 if raw[25] == 2 else 4
    stride = 1 + receipt['width'] * channels
    expected = stride * receipt['height']
    total = 0
    inflater = zlib.decompressobj()

    def consume(data):
        nonlocal total
        if total + len(data) > expected:
            raise ValueError('PNG_INFLATED_SIZE')
        # Each scanline starts with a filter type in [0,4]. No reconstruction.
        first = (-total) % stride
        if any(value > 4 for value in data[first::stride]):
            raise ValueError('PNG_FILTER')
        total += len(data)

    offset = 8
    try:
        while offset < len(raw):
            length, kind = struct.unpack_from('>I4s', raw, offset)
            if kind == b'IDAT':
                for start in range(offset + 8, offset + 8 + length, _BLOCK):
                    data = raw[start:min(start + _BLOCK, offset + 8 + length)]
                    while data:
                        if inflater.eof:
                            raise ValueError('PNG_TRAILING_STREAM')
                        limit = min(_BLOCK, expected - total + 1)
                        consume(inflater.decompress(data, limit))
                        if inflater.unused_data:
                            raise ValueError('PNG_TRAILING_STREAM')
                        data = inflater.unconsumed_tail
            offset += length + 12
        # Do not use flush(): it does not enforce a maximum output length.
        # Drain any buffered output under the same exact size bound.
        while not inflater.eof:
            out = inflater.decompress(b'', min(_BLOCK, expected - total + 1))
            if not out:
                break
            consume(out)
        if not inflater.eof or inflater.unused_data or total != expected:
            raise ValueError('PNG_INCOMPLETE_STREAM')
    except zlib.error:
        raise ValueError('PNG_COMPRESSION') from None
    return {**receipt, 'version': 'png-scanline-validation-v1',
            'state': 'SCANLINES_VALIDATED', 'inflated_bytes': total,
            'channels': channels, 'pixels_decoded': False,
            'content_analyzed': False}
