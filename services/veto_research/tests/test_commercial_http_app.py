import asyncio
import json
from threading import Event
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from veto_research.commercial_http_app import make_app
from veto_research.commercial_http_bridge import TURN

ORIGIN = 'https://qa.example.com'
FLAGS = dict.fromkeys(('VETO_UHI_HTTP_HOST_ENABLED', 'VETO_UHI_CHARTS_SESSION_ENABLED',
    'VETO_UHI_COMMERCIAL_API_ENABLED', 'VETO_UHI_TRUSTED_PLANNER_ENABLED'), 'true')
SCOPE = dict(type='http', path=TURN, method='POST', headers=[
    (b'origin', ORIGIN.encode()), (b'authorization', b'Bearer a.b.c'),
    (b'content-type', b'application/json')])


class AppTests(unittest.IsolatedAsyncioTestCase):
    def app(self, **kwargs):
        return make_app(env=kwargs.pop('env', dict(FLAGS)), allowed_origin=ORIGIN,
                        bindings=object(), **kwargs)

    async def request(self, app, *, scope=SCOPE, disconnect=None):
        messages = []
        queue = asyncio.Queue()
        queue.put_nowait({'type': 'http.request', 'body': b'{}'})
        async def receive():
            if not queue.empty():
                return queue.get_nowait()
            if disconnect is not None:
                await disconnect.wait()
                return {'type': 'http.disconnect'}
            return await queue.get()
        async def send(message):
            messages.append(message)
        await app(scope, receive, send)
        return messages

    def code(self, messages):
        return messages[0]['status'], json.loads(messages[1]['body'])['code']

    @patch('veto_research.commercial_http_app.dispatch')
    async def test_default_off_and_invalid_ingress(self, dispatch):
        self.assertEqual(self.code(await self.request(self.app(env={}))), (404, 'UNAVAILABLE'))
        self.assertEqual(self.code(await self.request(self.app(), scope=dict(SCOPE, method='GET'))),
                         (405, 'INVALID_REQUEST'))
        dispatch.assert_not_called()

    @patch('veto_research.commercial_http_app.dispatch')
    async def test_single_dispatch_and_no_store(self, dispatch):
        dispatch.return_value = SimpleNamespace(status=200, body={'code': 'OK', 'answer': 'Привет'})
        messages = await self.request(self.app())
        self.assertEqual(self.code(messages), (200, 'OK'))
        self.assertIn((b'cache-control', b'private, no-store'), messages[0]['headers'])
        dispatch.assert_called_once()

    @patch('veto_research.commercial_http_app.dispatch')
    async def test_timeout_keeps_slot_until_worker_finishes(self, dispatch):
        stop, completed = Event(), Event()
        observed = []
        def blocking(**kwargs):
            try:
                stop.wait(2)
                observed.append(kwargs['cancelled']())
                return SimpleNamespace(status=200, body={'code': 'OK'})
            finally:
                completed.set()
        dispatch.side_effect = blocking
        app = self.app(max_active=1, timeout=.05)
        try:
            self.assertEqual(self.code(await self.request(app)), (409, 'RECONCILIATION_REQUIRED'))
            self.assertEqual(self.code(await self.request(app)), (503, 'HOST_BUSY'))
            dispatch.assert_called_once()
        finally:
            stop.set()
            self.assertTrue(await asyncio.to_thread(completed.wait, 2))
        self.assertEqual(observed, [True])
        dispatch.side_effect = None
        dispatch.return_value = SimpleNamespace(status=200, body={'code': 'OK'})
        for _ in range(100):
            result = self.code(await self.request(app))
            if result[0] == 200:
                break
            await asyncio.sleep(.01)
        self.assertEqual(result, (200, 'OK'))

    @patch('veto_research.commercial_http_app.dispatch')
    async def test_disconnect_before_dispatch(self, dispatch):
        disconnect = asyncio.Event()
        disconnect.set()
        self.assertEqual(await self.request(self.app(), disconnect=disconnect), [])
        dispatch.assert_not_called()

    @patch('veto_research.commercial_http_app.dispatch')
    async def test_disconnect_during_worker_no_delivery(self, dispatch):
        entered, stop, completed = Event(), Event(), Event()
        disconnected = asyncio.Event()
        observed = []
        def blocking(**kwargs):
            entered.set()
            try:
                stop.wait(2)
                observed.append(kwargs['cancelled']())
                return SimpleNamespace(status=200, body={'code': 'OK'})
            finally:
                completed.set()
        dispatch.side_effect = blocking
        app = self.app(max_active=1)
        task = asyncio.create_task(self.request(app, disconnect=disconnected))
        try:
            self.assertTrue(await asyncio.to_thread(entered.wait, 2))
            disconnected.set()
            self.assertEqual(await asyncio.wait_for(task, 1), [])
            self.assertEqual(self.code(await self.request(app)), (503, 'HOST_BUSY'))
        finally:
            stop.set()
            self.assertTrue(await asyncio.to_thread(completed.wait, 2))
            await asyncio.gather(task, return_exceptions=True)
        self.assertEqual(observed, [True])

    @patch('veto_research.commercial_http_app.dispatch')
    async def test_gate_closure_and_invalid_output(self, dispatch):
        env = dict(FLAGS)
        def close(**kwargs):
            env.clear()
            return SimpleNamespace(status=200, body={'code': 'OK', 'answer': 'hidden'})
        dispatch.side_effect = close
        self.assertEqual(self.code(await self.request(self.app(env=env))), (409, 'RECONCILIATION_REQUIRED'))
        dispatch.side_effect = None
        dispatch.return_value = SimpleNamespace(status=200, body={'code': 'OK', 'answer': 'x'*600000})
        self.assertEqual(self.code(await self.request(self.app())), (409, 'RECONCILIATION_REQUIRED'))
