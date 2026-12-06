"""Private document intake. No public proxy, storage, model calls or PDF parsing."""
import asyncio
import re
from threading import BoundedSemaphore

from fastapi import HTTPException, Request
from starlette.concurrency import run_in_threadpool
from starlette.requests import ClientDisconnect
from starlette.responses import JSONResponse

from .document_intake import MAX_CSV, MAX_PNG, extract_financial_csv
from .png_stream import validate_png_stream

_SLOTS = BoundedSemaphore(2)
_FORMATS = {'text/csv': (MAX_CSV, extract_financial_csv),
            'image/png': (MAX_PNG, validate_png_stream)}


def _allowed(actor, env):
    return (env.get('VETO_RESEARCH_DOCUMENT_INTAKE_ENABLED') == 'true'
            and str(actor) in {x.strip().lower() for x in
                               env.get('VETO_RESEARCH_DOCUMENT_OPERATOR_IDS', '').split(',')})


def _header(request, name):
    values = request.headers.getlist(name)
    return values[0] if len(values) == 1 else None


async def receive_document(request: Request, actor, *, session, quota, env):
    # The existing private API must authenticate the gateway and assert actor first.
    if not _allowed(actor, env):
        raise HTTPException(404, 'NOT_FOUND')
    if request.url.query or _header(request, 'x-veto-document-consent') != 'true':
        raise HTTPException(400, 'DOCUMENT_CONSENT_OR_SCOPE')
    kind = _header(request, 'content-type')
    if kind not in _FORMATS or request.headers.getlist('content-encoding') or request.headers.getlist('transfer-encoding'):
        raise HTTPException(415, 'DOCUMENT_FORMAT')
    limit, parser = _FORMATS[kind]
    length = _header(request, 'content-length')
    if length is None or not re.fullmatch(r'[1-9][0-9]{0,7}', length):
        raise HTTPException(411, 'DOCUMENT_LENGTH_REQUIRED')
    declared = int(length)
    if declared > limit:
        raise HTTPException(413, 'DOCUMENT_SIZE')
    if not _SLOTS.acquire(blocking=False):
        raise HTTPException(429, 'DOCUMENT_BUSY')
    try:
        def reserve():
            with session(actor) as conn:
                # Reuse existing actor-scoped research quota, no migration.
                return quota(conn, actor, 'research', 8)
        try:
            permitted = await run_in_threadpool(reserve)
        except Exception:
            raise HTTPException(503, 'DOCUMENT_UNAVAILABLE') from None
        if not permitted:
            raise HTTPException(429, 'RESEARCH_QUOTA')
        if not _allowed(actor, env):
            raise HTTPException(404, 'NOT_FOUND')
        data = bytearray()
        try:
            async with asyncio.timeout(10):
                async for chunk in request.stream():
                    if len(chunk) > declared - len(data):
                        raise HTTPException(413, 'DOCUMENT_SIZE')
                    data.extend(chunk)
        except TimeoutError:
            raise HTTPException(408, 'DOCUMENT_TIMEOUT') from None
        except ClientDisconnect:
            raise HTTPException(400, 'DOCUMENT_INCOMPLETE') from None
        if len(data) != declared:
            raise HTTPException(400, 'DOCUMENT_INCOMPLETE')
        try:
            result = await run_in_threadpool(parser, bytes(data))
        except ValueError:
            raise HTTPException(422, 'DOCUMENT_INVALID') from None
        if not _allowed(actor, env):
            raise HTTPException(404, 'NOT_FOUND')
        return JSONResponse(result, headers={'Cache-Control': 'no-store',
                                             'X-Content-Type-Options': 'nosniff'})
    finally:
        _SLOTS.release()
