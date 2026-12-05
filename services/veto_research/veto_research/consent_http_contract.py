"""Strict unmounted HTTP request contract for UHI consent; no I/O."""
import json
import re
from uuid import UUID

MAX_BYTES = 8192
HASH = re.compile(r'[0-9a-f]{64}')


def _unique(pairs):
    result = {}
    for k, v in pairs:
        if k in result:
            raise ValueError('INVALID_REQUEST')
        result[k] = v
    return result


def parse_consent_request(*, raw, method, content_type, origin, allowed_origin,
                          authorization, content_length=None, content_encoding=None):
    """Host must reject duplicate headers and limit incoming stream before buffering.

    allowed_origin is server configuration, never inferred from Host/forwarded headers.
    This validates shape only; the original bearer must be independently verified.
    """
    if method != 'POST' or type(allowed_origin) is not str or not re.fullmatch(
            r'https://[a-z0-9.-]+(?::[0-9]{1,5})?', allowed_origin) or origin != allowed_origin:
        raise ValueError('INVALID_ORIGIN_OR_METHOD')
    if type(authorization) is not str or len(authorization) > 8192 or not re.fullmatch(
            r'Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+', authorization):
        raise ValueError('AUTH_REQUIRED')
    if type(content_type) is not str or content_type.strip().lower() != 'application/json':
        raise ValueError('INVALID_CONTENT_TYPE')
    if content_encoding not in (None, 'identity'):
        raise ValueError('INVALID_CONTENT_ENCODING')
    if type(raw) is not bytes or not 0 < len(raw) <= MAX_BYTES:
        raise ValueError('INVALID_REQUEST')
    if content_length is not None and (type(content_length) is not str
            or not re.fullmatch(r'[0-9]{1,5}', content_length)
            or int(content_length) != len(raw)):
        raise ValueError('INVALID_REQUEST')
    try:
        value = json.loads(raw.decode('utf-8'), object_pairs_hook=_unique)
        if type(value) is not dict or type(value.get('action')) is not str:
            raise ValueError('INVALID_REQUEST')
        action = value['action']
        required = {'preview': {'action', 'request_id', 'text'},
                    'capture': {'action', 'request_id', 'text', 'body_sha256', 'confirmation'},
                    'revoke': {'action', 'request_id', 'body_sha256'}}
        if action not in required or set(value) != required[action]:
            raise ValueError('INVALID_REQUEST')
        request = UUID(value['request_id'])
        if not request.int or str(request) != value['request_id']:
            raise ValueError('INVALID_REQUEST')
        text = value.get('text')
        if action != 'revoke':
            if type(text) is not str or not text.strip() or len(text) > 1600 or '\x00' in text:
                raise ValueError('INVALID_REQUEST')
            text.encode('utf-8', errors='strict')
        for k in required[action] & {'body_sha256', 'confirmation'}:
            if type(value[k]) is not str or not HASH.fullmatch(value[k]):
                raise ValueError('INVALID_REQUEST')
        return dict(action=action, request=request, text=text,
                    body_sha256=value.get('body_sha256'), confirmation=value.get('confirmation'))
    except (ValueError, TypeError, AttributeError, UnicodeError, RecursionError):
        raise ValueError('INVALID_REQUEST') from None
