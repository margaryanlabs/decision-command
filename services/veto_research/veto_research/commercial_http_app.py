"""Unmounted, bounded ASGI adapter for the existing UHI HTTP bridge.

One instance per event loop. The deployment must supply trusted bindings,
finite upstream I/O deadlines and a process-wide/proxy concurrency limit.
A timed-out worker retains its slot until it actually finishes. No retries.
"""
import asyncio
import json
from threading import Event

from .commercial_http_bridge import admit, dispatch, enabled
from .commercial_http_host import IngressError

MAX_RESPONSE_BYTES = 512 * 1024


def make_app(*, env, allowed_origin, bindings, max_active=4, timeout=20.0):
    if (type(max_active) is not int or not 1 <= max_active <= 16
            or type(timeout) not in (int, float) or not 0 < timeout <= 60):
        raise ValueError('INVALID_HOST_LIMITS')
    active = 0

    async def respond(send, status, body):
        try:
            if type(status) is not int or not 200 <= status <= 599 or type(body) is not dict:
                raise ValueError('INVALID_REPLY')
            raw = json.dumps(body, ensure_ascii=False, allow_nan=False,
                             separators=(',', ':')).encode('utf-8')
            if len(raw) > MAX_RESPONSE_BYTES:
                raise ValueError('REPLY_LIMIT')
        except (ValueError, TypeError, UnicodeError, RecursionError):
            status, raw = 409, b'{"code":"RECONCILIATION_REQUIRED"}'
        await send({'type': 'http.response.start', 'status': status, 'headers': [
            (b'content-type', b'application/json'), (b'cache-control', b'private, no-store'),
            (b'vary', b'Authorization'), (b'x-content-type-options', b'nosniff'),
            (b'content-length', str(len(raw)).encode('ascii'))]})
        await send({'type': 'http.response.body', 'body': raw})

    async def error(send, status, code):
        await respond(send, status, {'version': 'uhi-commercial-api-v1', 'code': code})

    async def app(scope, receive, send):
        nonlocal active
        if scope.get('type') != 'http':
            raise ValueError('HTTP_ONLY')
        path = scope.get('path')
        if not isinstance(path, str) or not enabled(env, path):
            await error(send, 404, 'UNAVAILABLE')
            return
        if active >= max_active:
            await error(send, 503, 'HOST_BUSY')
            return
        active += 1
        worker = watcher = None
        cancelled = Event()

        def release(done):
            nonlocal active
            active -= 1
            # Retrieve exceptions even if the HTTP request has gone away.
            if not done.cancelled():
                done.exception()

        async def watch_disconnect():
            try:
                await receive()
            finally:
                cancelled.set()

        try:
            try:
                path, ingress = await admit(scope, receive, env=env, allowed_origin=allowed_origin)
            except IngressError as exc:
                await error(send, exc.status, 'INVALID_REQUEST')
                return
            watcher = asyncio.create_task(watch_disconnect())
            # Give an already queued disconnect priority over dispatch.
            await asyncio.sleep(0)
            if cancelled.is_set():
                return
            worker = asyncio.create_task(asyncio.to_thread(dispatch, env=env, path=path,
                ingress=ingress, bindings=bindings, allowed_origin=allowed_origin,
                cancelled=cancelled.is_set))
            worker.add_done_callback(release)
            done, _ = await asyncio.wait((worker, watcher), timeout=timeout,
                                         return_when=asyncio.FIRST_COMPLETED)
            if watcher in done or cancelled.is_set():
                return
            if worker not in done:
                cancelled.set()
                await error(send, 409, 'RECONCILIATION_REQUIRED')
                return
            try:
                result = worker.result()
                status, body = result.status, result.body
            except Exception:
                await error(send, 409, 'RECONCILIATION_REQUIRED')
                return
            if not enabled(env, path):
                await error(send, 409, 'RECONCILIATION_REQUIRED')
                return
            if not cancelled.is_set():
                await respond(send, status, body)
        finally:
            cancelled.set()
            if watcher is not None:
                watcher.cancel()
                await asyncio.gather(watcher, return_exceptions=True)
            if worker is None:
                active -= 1

    return app
