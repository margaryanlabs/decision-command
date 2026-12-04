"""Consent contract regression tests; fake transaction and session boundaries."""
import asyncio
from dataclasses import replace
import unittest
from uuid import UUID

from veto_research.commercial_api_gateway import SessionIdentity
from veto_research.openrouter_execution import Dispatch, body_for, digest
from veto_research.request_consent import ConsentOffer, offer_terms, consent_action, bounded_body
from veto_research.unified_intelligence_policy import DataScope, Mode


class DB:
    autocommit = False

    def __init__(self, result=True, lose_ack=False):
        self.result, self.lose_ack, self.calls = result, lose_ack, []
        self.on_execute = lambda: None
        self.rolled_back = False

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.rolled_back = args[0] is not None
        if self.lose_ack:
            raise RuntimeError("lost acknowledgement")

    def execute(self, sql, args):
        self.calls.append((sql, args))
        self.on_execute()
        return self

    def fetchone(self):
        return (self.result,)


class ConsentTests(unittest.TestCase):
    def setUp(self):
        self.now = 1700000000000
        self.actor, self.request, self.session = (UUID(int=i) for i in (1, 2, 3))
        self.identity = SessionIdentity(self.actor, self.session, self.now + 600000)
        d = Dispatch(actor=self.actor, request_id=self.request, mode=Mode.PULSE,
                     model_id="vendor/model", provider_slug="vendor", output_cap=64,
                     prompt_price_per_million=1, completion_price_per_million=1,
                     cap_microusd=1000, reserved_credits=1, funded_microusd=10000,
                     funding_fee_microusd=0, expires_ms=self.now+60000,
                     scope=DataScope.PUBLIC, export_sha256="0"*64)
        self.text = "hello"
        d = replace(d, export_sha256=digest(body_for(d, self.text)))
        self.offer = ConsentOffer(d, "a"*64, "Vendor")
        self.terms = offer_terms(offer=self.offer, identity=self.identity,
                                 request=self.request, text=self.text, now=self.now)
        self.db = DB()
        self.env = {"VETO_UHI_CONSENT_API_ENABLED": "true"}

    def run_action(self, **overrides):
        params = dict(env=self.env, action="capture", request=self.request,
                      body_sha256=self.offer.dispatch.export_sha256,
                      confirmation=digest(self.terms), text=self.text,
                      verify_session=lambda: self.identity,
                      read_offer=lambda actor, request: self.offer,
                      connect=lambda: self.db, clock_ms=lambda: self.now)
        params.update(overrides)
        return consent_action(**params)

    def test_default_off(self):
        self.assertEqual(self.run_action(env={}).status, 404)
        self.assertEqual(self.db.calls, [])

    def test_exact_capture(self):
        self.assertEqual(self.run_action().body["code"], "CONSENT_CAPTURED")
        self.assertEqual(len(self.db.calls), 1)
        sql, args = self.db.calls[0]
        self.assertIn("capture_request_consent", sql)
        self.assertEqual(args[:5], (self.actor, self.request, self.terms["body_sha256"], "a"*64, 1000))

    def test_changed_offer(self):
        self.offer = replace(self.offer, endpoint_revision="b"*64)
        self.assertEqual(self.run_action().status, 403)
        self.assertEqual(self.db.calls, [])

    def test_changed_text(self):
        self.assertEqual(self.run_action(text="hi").status, 403)
        self.assertEqual(self.db.calls, [])

    def test_changed_session(self):
        self.identity = replace(self.identity, session=UUID(int=4))
        self.assertEqual(self.run_action().status, 403)
        self.assertEqual(self.db.calls, [])

    def test_session_loss_before_write(self):
        values = iter([self.identity, self.identity, None])
        self.assertEqual(self.run_action(verify_session=lambda: next(values)).status, 401)
        self.assertEqual(self.db.calls, [])

    def test_expiry(self):
        self.now += 60000
        self.assertEqual(self.run_action().status, 403)
        self.assertEqual(self.db.calls, [])

    def test_revocation_after_expiry_without_quote(self):
        self.now += 60000
        self.assertEqual(self.run_action(action="revoke", confirmation=None, text=None,
                                        read_offer=None).body["code"], "CONSENT_REVOKED")
        self.assertIn("revoke_request_consent", self.db.calls[0][0])

    def test_db_rejection(self):
        self.db.result = False
        self.assertEqual(self.run_action().status, 403)
        self.assertEqual(len(self.db.calls), 1)

    def test_ambiguous_commit_no_retry(self):
        self.db.lose_ack = True
        self.assertEqual(self.run_action().body["code"], "RECONCILIATION_REQUIRED")
        self.assertEqual(len(self.db.calls), 1)

    def test_planner_disabled_during_capture_rolls_back(self):
        live = [True]
        self.db.on_execute = lambda: live.__setitem__(0, False)
        self.assertEqual(self.run_action(capture_allowed=lambda: live[0]).body["code"],
                         "RECONCILIATION_REQUIRED")
        self.assertTrue(self.db.rolled_back)
        self.assertEqual(len(self.db.calls), 1)

    def test_session_revoked_during_capture_rolls_back(self):
        live = [self.identity]
        self.db.on_execute = lambda: live.__setitem__(0, None)
        self.assertEqual(self.run_action(verify_session=lambda: live[0]).body["code"],
                         "RECONCILIATION_REQUIRED")
        self.assertTrue(self.db.rolled_back)

    def test_expiry_during_capture_rolls_back(self):
        self.db.on_execute = lambda: setattr(self, "now", self.offer.dispatch.expires_ms)
        self.assertEqual(self.run_action().body["code"], "RECONCILIATION_REQUIRED")
        self.assertTrue(self.db.rolled_back)

    def test_revoke_ignores_capture_guard(self):
        self.assertEqual(self.run_action(action="revoke", confirmation=None, text=None,
                         capture_allowed=lambda: False).body["code"], "CONSENT_REVOKED")
        self.assertFalse(self.db.rolled_back)

    def test_body_bounds(self):
        async def chunks(*values):
            for value in values:
                yield value
        self.assertEqual(asyncio.run(bounded_body(chunks(b"a", b"b"))), b"ab")
        for values in ((b"",), (b"x"*8193,), (b"x"*8192, b"y"), ("x",)):
            with self.assertRaises(ValueError):
                asyncio.run(bounded_body(chunks(*values)))


if __name__ == "__main__":
    unittest.main()
