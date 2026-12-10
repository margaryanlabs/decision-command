import unittest
from unittest.mock import Mock, patch
from veto_research.commercial_http_bridge import HostBindings, TURN, admit, dispatch
from veto_research.commercial_http_host import Ingress, IngressError
from veto_research.commercial_api_gateway import reply

ORIGIN = 'https://qa.example.com'
CONSENT = '/v1/uhi/commercial/consent/ru'
FLAGS = dict.fromkeys(('VETO_UHI_HTTP_HOST_ENABLED', 'VETO_UHI_CHARTS_SESSION_ENABLED',
    'VETO_UHI_COMMERCIAL_API_ENABLED', 'VETO_UHI_TRUSTED_PLANNER_ENABLED',
    'VETO_UHI_CONSENT_API_ENABLED'), 'true')


class BridgeTests(unittest.IsolatedAsyncioTestCase):
    async def test_disabled_before_body(self):
        receive = Mock(side_effect=AssertionError('must not read'))
        with self.assertRaises(IngressError) as caught:
            await admit({'path': TURN}, receive, env={}, allowed_origin=ORIGIN)
        self.assertEqual(caught.exception.status, 404)
        receive.assert_not_called()

    async def test_ingress_exact_route(self):
        async def receive():
            return {'type': 'http.request', 'body': b'{}'}
        scope = dict(type='http', path=TURN, method='POST', headers=[
            (b'origin', ORIGIN.encode()), (b'authorization', b'Bearer a.b.c'),
            (b'content-type', b'application/json')])
        path, body = await admit(scope, receive, env=FLAGS, allowed_origin=ORIGIN)
        self.assertEqual((path, body.raw), (TURN, b'{}'))

    def setUp(self):
        self.env = dict(FLAGS)
        self.bindings = HostBindings(object(), object(), *[Mock() for _ in range(6)])
        self.ingress = Ingress(b'{}', 'Bearer a.b.c', ORIGIN, 'application/json', None, None)

    def run_dispatch(self, path=TURN, **overrides):
        args = dict(env=self.env, path=path, ingress=self.ingress, bindings=self.bindings,
                    allowed_origin=ORIGIN, cancelled=lambda: False)
        args.update(overrides)
        return dispatch(**args)

    @patch('veto_research.trusted_request_planner.charts_commercial_api')
    def test_turn_reuses_gateway(self, gateway):
        gateway.return_value = reply(200, 'GENERAL_RESPONSE', answer='hello')
        result = self.run_dispatch()
        self.assertEqual(result.body['answer'], 'hello')
        gateway.assert_called_once()
        args = gateway.call_args.kwargs
        self.assertIs(args['read_quote'], self.bindings.read_quote)
        self.assertIs(args['auth_client'], self.bindings.auth_client)
        self.assertEqual(args['authorization'], 'Bearer a.b.c')
        self.assertEqual(result.headers()['Cache-Control'], 'private, no-store')

    @patch('veto_research.consent_gateway.consent_gateway')
    def test_consent_revoke_available_without_planner(self, gateway):
        self.env.pop('VETO_UHI_TRUSTED_PLANNER_ENABLED')
        gateway.return_value = reply(200, 'CONSENT_REVOKED')
        self.assertEqual(self.run_dispatch(CONSENT).body['code'], 'CONSENT_REVOKED')
        self.assertEqual(gateway.call_args.kwargs['locale'], 'ru')
        self.assertIs(gateway.call_args.kwargs['read_offer'], self.bindings.read_offer)
        self.assertEqual(self.run_dispatch().status, 404)

    @patch('veto_research.consent_gateway.consent_gateway')
    def test_consent_receives_live_cancellation_guard(self, gateway):
        disconnected = [False]
        def change(**kwargs):
            self.assertFalse(kwargs['cancelled']())
            disconnected[0] = True
            self.assertTrue(kwargs['cancelled']())
            return reply(200, 'CONSENT_CAPTURED')
        gateway.side_effect = change
        result = self.run_dispatch(CONSENT, cancelled=lambda: disconnected[0])
        self.assertEqual(result.body['code'], 'RECONCILIATION_REQUIRED')
        gateway.assert_called_once()

    @patch('veto_research.trusted_request_planner.charts_commercial_api')
    def test_denied_never_dispatches(self, gateway):
        self.assertEqual(self.run_dispatch(allowed_origin='https://wrong.example.com').status, 503)
        self.assertEqual(self.run_dispatch(cancelled=lambda: True).body['code'], 'REQUEST_CANCELLED')
        self.assertEqual(self.run_dispatch('/wrong').status, 404)
        gateway.assert_not_called()

    @patch('veto_research.trusted_request_planner.charts_commercial_api')
    def test_ambiguous_failure_no_retry(self, gateway):
        gateway.side_effect = RuntimeError('secret-provider-error')
        result = self.run_dispatch()
        self.assertEqual(result.body['code'], 'RECONCILIATION_REQUIRED')
        self.assertNotIn('secret', str(result.body))
        gateway.assert_called_once()

    @patch('veto_research.trusted_request_planner.charts_commercial_api')
    def test_revoked_gate_no_delivery(self, gateway):
        def change(**kwargs):
            self.env.pop('VETO_UHI_HTTP_HOST_ENABLED')
            self.assertTrue(kwargs['cancelled']())
            return reply(200, 'GENERAL_RESPONSE', answer='not delivered')
        gateway.side_effect = change
        result = self.run_dispatch()
        self.assertEqual(result.body['code'], 'RECONCILIATION_REQUIRED')
        self.assertNotIn('answer', result.body)
        gateway.assert_called_once()
