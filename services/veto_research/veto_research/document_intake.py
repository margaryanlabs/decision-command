"""Bounded, non-persistent inspection of untrusted user attachments.
No OCR, image decoding, PDF parsing, official-source verification or trade authority.
"""
import csv
from datetime import date
from decimal import Decimal
from hashlib import sha256
import re
import struct
import zlib

MAX_CSV = 64 * 1024
MAX_PNG = 8 * 1024 * 1024
MAX_ROWS = 128
METRICS = {
    'REVENUE': 'USD', 'NET_INCOME': 'USD', 'FREE_CASH_FLOW': 'USD',
    'DILUTED_EPS': 'USD_PER_SHARE', 'CLOSE': 'USD', 'RETURN': 'PERCENT',
}
NUMBER = re.compile(r'-?(?:0|[1-9][0-9]{0,15})(?:\.[0-9]{1,8})?\Z')
PNG_SIGNATURE = b'\x89PNG\r\n\x1a\n'


def _base(raw, kind):
    return {'version': 'document-intake-v1', 'kind': kind,
            'sha256': sha256(raw).hexdigest(), 'bytes': len(raw),
            'source': 'USER_SUPPLIED', 'verification': 'UNVERIFIED_CONTENT',
            'archive_state': 'NOT_PERSISTED', 'authorizes_trade': False}


def extract_financial_csv(raw):
    """Strict template only; amounts stay exact decimal strings, not trusted facts."""
    if not isinstance(raw, bytes) or not 0 < len(raw) <= MAX_CSV:
        raise ValueError('SIZE')
    try:
        text = raw.decode('utf-8-sig', errors='strict')
    except UnicodeError:
        raise ValueError('ENCODING') from None
    if any(ord(c) < 32 and c not in '\r\n' for c in text):
        raise ValueError('CONTROL_CHARACTER')
    # No quoted multiline fields or arbitrary spreadsheet formulas. Exact template.
    # Accept only LF and CRLF so source_row maps to actual template records.
    text = text.replace('\r\n', '\n')
    if any(c in text for c in ('\r', '\x85', '\u2028', '\u2029')):
        raise ValueError('LINE_ENDING')
    lines = text.removesuffix('\n').split('\n')
    if not 2 <= len(lines) <= MAX_ROWS + 1 or any(len(line) > 256 for line in lines):
        raise ValueError('ROW_LIMIT')
    if lines[0] != 'metric,value,unit,period_end':
        raise ValueError('SCHEMA')
    facts, seen = [], set()
    for row_no, line in enumerate(lines[1:], 2):
        if '"' in line or line.count(',') != 3:
            raise ValueError('SCHEMA')
        metric, value, unit, period = next(csv.reader([line], strict=True))
        if METRICS.get(metric) != unit or not NUMBER.fullmatch(value):
            raise ValueError('METRIC_OR_VALUE')
        if not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', period):
            raise ValueError('PERIOD')
        try:
            date.fromisoformat(period)
        except ValueError:
            raise ValueError('PERIOD') from None
        key = (metric, period)
        if key in seen:
            raise ValueError('DUPLICATE_METRIC_PERIOD')
        seen.add(key)
        if metric == 'CLOSE' and Decimal(value) <= 0:
            raise ValueError('METRIC_OR_VALUE')
        facts.append({'metric': metric, 'value_decimal': value, 'unit': unit,
                      'period_end': period, 'source_row': row_no})
    return {**_base(raw, 'FINANCIAL_CSV'), 'state': 'EXTRACTED_UNVERIFIED',
            'facts': facts, 'instrument': None, 'forecast': None}


def inspect_png(raw):
    """Bounded PNG envelope checks, no decompression or claim about pixels."""
    if not isinstance(raw, bytes) or not 45 <= len(raw) <= MAX_PNG:
        raise ValueError('SIZE')
    if not raw.startswith(PNG_SIGNATURE):
        raise ValueError('SIGNATURE')
    offset, count, width, height = 8, 0, None, None
    idat_bytes = 0
    ended = False
    # Restricted screenshot subset: validate only bounded metadata envelopes.
    # Reject unknown chunks and animation; never decode the image.
    allowed = {b'IHDR', b'IDAT', b'IEND', b'PLTE', b'tRNS', b'sRGB', b'gAMA', b'cHRM', b'pHYs'}
    seen = set()
    while offset < len(raw):
        count += 1
        if count > 1024 or len(raw) - offset < 12:
            raise ValueError('CHUNK_LIMIT')
        length, kind = struct.unpack_from('>I4s', raw, offset)
        end = offset + 12 + length
        if end > len(raw) or kind not in allowed:
            raise ValueError('CHUNK')
        data = memoryview(raw)[offset+8:end-4]
        if zlib.crc32(memoryview(raw)[offset+4:end-4]) != struct.unpack_from('>I', raw, end-4)[0]:
            raise ValueError('CRC')
        if count == 1 and kind != b'IHDR':
            raise ValueError('IHDR')
        if kind == b'IHDR':
            if count != 1 or length != 13:
                raise ValueError('IHDR')
            width, height, depth, color, compression, filtering, interlace = struct.unpack('>IIBBBBB', data)
            if not 1 <= width <= 4096 or not 1 <= height <= 4096 or width * height > 12_000_000:
                raise ValueError('DIMENSIONS')
            if depth != 8 or color not in (2, 6) or compression or filtering or interlace:
                raise ValueError('UNSUPPORTED_PNG')
        elif kind == b'IDAT':
            idat_bytes += length
        elif kind == b'IEND':
            if length or not idat_bytes or end != len(raw):
                raise ValueError('IEND')
            ended = True
        elif kind in seen or b'IDAT' in seen or kind in (b'PLTE', b'tRNS'):
            raise ValueError('UNSUPPORTED_PNG')
        else:
            expected = {b'sRGB': 1, b'gAMA': 4, b'cHRM': 32, b'pHYs': 9}
            if (length != expected[kind]
                    or (kind == b'sRGB' and data[0] > 3)
                    or (kind == b'gAMA' and struct.unpack('>I', data)[0] == 0)
                    or (kind == b'pHYs' and data[8] > 1)):
                raise ValueError('INVALID_PNG_METADATA')
        seen.add(kind)
        offset = end
    if not ended:
        raise ValueError('IEND')
    return {**_base(raw, 'PNG'), 'state': 'STRUCTURE_ONLY', 'width': width,
            'height': height, 'facts': [], 'pixels_decoded': False, 'forecast': None}
