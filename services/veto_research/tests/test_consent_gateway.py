import json
from types import SimpleNamespace as NS
import unittest
from unittest.mock import patch
from uuid import UUID
from veto_research import consent_gateway as g


class GatewayTests(unittest.TestCase):
    def setUp(self):
        self.actor, self.session, self.request = (UUID(int=i) for i in (1, 2, 3))
        self.identity = NS(actor=self.actor, session=self.session)
        self.env = dict(VETO_UHI_CONSENT_API_ENABLED='true',
                        VETO_UHI_CHARTS_SESSION_ENABLED='true',
                        VETO_UHI_TRUSTED_PLANNER_ENABLED='true')
        self.input = dict(action='preview', request_id=str(self.request), text='hello')
        self.args = dict(env=self.env, method='POST', content_type='application/json',
                         origin='https://vetointelligence.com', allowed_origin='https://vetointelligence.com',
                         authorization='Bearer a.b.c', auth_client=object(), read_session_status=object(),
                         read_offer=self.read_offer, assess_native=object(), connect=object(),
                         clock_ms=lambda: 1000, locale='en')
        self.offer_calls = []
        self.dispatch = object()
        self.terms = dict(actor=str(self.actor), session=str(self.session), request_id=str(self.request),
                          body_sha256='a'*64, cap_microusd=1000, expires_ms=2000)
        self.patchers = [patch.object(g, 'verify_charts_session', return_value=self.identity),
                         patch.object(g, '_session', side_effect=lambda verify, clock: verify()),
                         patch.object(g, 'ConsentOffer', NS),
                         patch.object(g, 'prepare_public_turn', side_effect=self.plan),
                         patch.object(g, 'offer_terms', return_value=self.terms),
                         patch.object(g, 'consent_action', return_value=g.reply(200, 'TEST_ACTION'))]
        self.mocks = [p.start() for p in self.patchers]
        for p in self.patchers:
            self.addCleanup(p.stop)

    def read_offer(self, actor, request):
        self.offer_calls.append((actor, request))
        return NS(dispatch=self.dispatch)

    def plan(self, **kw):
        d = kw['read_quote'](kw['actor'], kw['request'])
        return NS(coverage=g.Coverage.GAP, dispatch=d)

    def run_gateway(self, **kw):
        return g.consent_gateway(raw=json.dumps(self.input).encode(), **(self.args | kw))

    def test_preview_and_bearer_binding(self):
        out = self.run_gateway()
        self.assertEqual(out.status, 200)
        self.assertEqual(out.body['code'], 'CONSENT_OFFER')
        self.assertNotIn('actor', out.body['offer'])
        self.assertNotIn('session', out.body['offer'])
        self.assertEqual(out.body['confirmation'], g.digest(self.terms))
        self.assertEqual(self.offer_calls, [(self.actor, self.request)])
        self.assertTrue(all(c.kwargs['authorization'] == 'Bearer a.b.c' for c in self.mocks[0].call_args_list))
        self.mocks[5].assert_not_called()

    def test_disabled(self):
        self.env.clear()
        self.assertEqual(self.run_gateway().status, 404)
        self.mocks[0].assert_not_called()

    def test_origin_rejected(self):
        self.assertEqual(self.run_gateway(origin='https://evil.example').status, 400)
        self.mocks[0].assert_not_called()

    def test_invalid_session(self):
        self.mocks[0].return_value = None
        self.assertEqual(self.run_gateway().status, 401)
        self.assertEqual(self.offer_calls, [])

    def test_native_first(self):
        self.mocks[3].side_effect = None
        self.mocks[3].return_value = None
        self.mocks[4].side_effect = ValueError('NO_OFFER')
        self.assertEqual(self.run_gateway().status, 403)
        self.assertEqual(self.offer_calls, [])

    def test_session_switch(self):
        self.mocks[0].side_effect = [self.identity, NS(actor=self.actor, session=UUID(int=9))]
        self.assertEqual(self.run_gateway().status, 401)
        self.mocks[4].assert_not_called()

    def test_capture_uses_approved_offer(self):
        self.input |= dict(action='capture', body_sha256='a'*64, confirmation='b'*64)
        self.assertEqual(self.run_gateway().status, 200)
        kw = self.mocks[5].call_args.kwargs
        self.assertEqual(kw['action'], 'capture')
        self.assertEqual(kw['request'], self.request)
        self.assertIs(kw['read_offer'](self.actor, self.request).dispatch, self.dispatch)

    def test_capture_guard_tracks_live_switch(self):
        self.input |= dict(action='capture', body_sha256='a'*64, confirmation='b'*64)
        self.assertEqual(self.run_gateway().status, 200)
        guard = self.mocks[5].call_args.kwargs['capture_allowed']
        self.assertTrue(guard())
        self.env['VETO_UHI_TRUSTED_PLANNER_ENABLED'] = 'false'
        self.assertFalse(guard())

    def test_cancelled_preview_does_not_authenticate(self):
        self.assertEqual(self.run_gateway(cancelled=lambda: True).body['code'], 'REQUEST_CANCELLED')
        self.mocks[0].assert_not_called()
        self.assertEqual(self.offer_calls, [])

    def test_cancelled_capture_disables_transaction_guard(self):
        self.input |= dict(action='capture', body_sha256='a'*64, confirmation='b'*64)
        cancelled = [False]
        self.assertEqual(self.run_gateway(cancelled=lambda: cancelled[0]).status, 200)
        guard = self.mocks[5].call_args.kwargs['capture_allowed']
        self.assertTrue(guard())
        cancelled[0] = True
        self.assertFalse(guard())

    def test_cancelled_preview_after_offer_is_not_delivered(self):
        cancelled = [False]
        def cancel(**kwargs):
            cancelled[0] = True
            return self.terms
        self.mocks[4].side_effect = cancel
        out = self.run_gateway(cancelled=lambda: cancelled[0])
        self.assertNotEqual(out.status, 200)
        self.assertNotIn('offer', out.body)

    def test_cancelled_revoke_remains_protective(self):
        self.input = dict(action='revoke', request_id=str(self.request), body_sha256='a'*64)
        self.assertEqual(self.run_gateway(cancelled=lambda: True).status, 200)
        self.assertEqual(self.mocks[5].call_args.kwargs['action'], 'revoke')
        self.assertEqual(self.offer_calls, [])

    def test_cancellation_callback_exception_fails_closed(self):
        def broken():
            raise RuntimeError('unavailable')
        self.assertEqual(self.run_gateway(cancelled=broken).body['code'], 'REQUEST_CANCELLED')
        self.mocks[0].assert_not_called()

    def test_preview_expired_at_delivery(self):
        self.terms['expires_ms'] = 1000
        self.assertEqual(self.run_gateway().status, 403)

    def test_preview_flag_disabled_during_terms(self):
        def disable(**kwargs):
            self.env['VETO_UHI_TRUSTED_PLANNER_ENABLED'] = 'false'
            return self.terms
        self.mocks[4].side_effect = disable
        self.assertEqual(self.run_gateway().status, 404)

    def test_revoke_no_planner_required(self):
        self.env.pop('VETO_UHI_TRUSTED_PLANNER_ENABLED')
        self.input = dict(action='revoke', request_id=str(self.request), body_sha256='a'*64)
        self.assertEqual(self.run_gateway().status, 200)
        self.assertEqual(self.mocks[5].call_args.kwargs['action'], 'revoke')
        self.mocks[3].assert_not_called()
        self.assertEqual(self.offer_calls, [])


if __name__ == '__main__':
    unittest.main()
