import unittest
from dataclasses import replace
from datetime import datetime,timedelta,timezone
from uuid import UUID
from veto_research.commercial_economy import load_economy
from veto_research.credit_grant_policy import welcome,paid_month,free_month

class GrantPolicyTests(unittest.TestCase):
    def setUp(self):
        self.e=load_economy({})
        self.actor=UUID(int=1)
        self.now=datetime(2026,12,3,tzinfo=timezone.utc)
        self.order=dict(user_id=str(self.actor),status="finished",provider="NOWPAYMENTS",
            billing_cycle="monthly",plan_code="PRO",verified=True,order_id="test-order",
            paid_period_from=self.now,paid_period_until=self.now+timedelta(days=31))
    def welcome(self,**overrides):
        args=dict(actor=self.actor,confirmed_at=self.now,now=self.now,
            eligibility_approved=True,already_issued=False,paid_active=False,
            available_welcome_budget_microusd=100000)
        args.update(overrides)
        return welcome(self.e,**args)
    def test_welcome(self):
        g=self.welcome()
        self.assertEqual(g.credits,100)
        self.assertEqual(g.expires_at,self.now+timedelta(days=7))
    def test_welcome_denials(self):
        for args in (dict(eligibility_approved=False),dict(already_issued=True),
            dict(paid_active=True),dict(available_welcome_budget_microusd=99999),
            dict(now=self.now+timedelta(days=7))):
            self.assertIsNone(self.welcome(**args))
    def test_paid(self):
        g=paid_month(self.e,actor=self.actor,order=self.order,now=self.now)
        self.assertEqual((g.source,g.credits),("paid:test-order",9000))
    def test_paid_requires_receipt(self):
        for args in (dict(verified=False),dict(status="refunded"),dict(billing_cycle="annual"),
            dict(user_id=str(UUID(int=2))),dict(plan_code="RESEARCH"),dict(provider="STARS")):
            self.assertIsNone(paid_month(self.e,actor=self.actor,order=dict(self.order,**args),now=self.now))
    def test_paid_expiration(self):
        self.assertIsNone(paid_month(self.e,actor=self.actor,order=self.order,
            now=self.order["paid_period_until"]))
    def test_free_month(self):
        g=free_month(self.e,now=self.now,verified_free=True,trial_finished=True,approved=True)
        self.assertEqual((g.source,g.credits,g.expires_at),
            ("free-monthly:2026-12",50,datetime(2027,1,1,tzinfo=timezone.utc)))
        self.assertIsNone(free_month(self.e,now=self.now,verified_free=True,trial_finished=False,approved=True))
    def test_welcome_confirmation_window_not_grant_time(self):
        g=self.welcome(now=self.now+timedelta(days=6))
        self.assertEqual(g.expires_at,self.now+timedelta(days=7))
        self.assertIsNone(self.welcome(now=self.now+timedelta(days=7)))
    def test_fixed_subsidy_override_requires_policy_revision(self):
        self.e=replace(self.e,welcome_credits=200)
        self.assertIsNone(self.welcome())
        self.e=load_economy({})
        self.e=replace(self.e,plans=dict(self.e.plans,FREE=replace(self.e.plans["FREE"],monthly_credits=51)))
        self.assertIsNone(free_month(self.e,now=self.now,verified_free=True,trial_finished=True,approved=True))
    def test_free_source_and_paid_exclusion(self):
        g=free_month(self.e,now=self.now,verified_free=True,trial_finished=True,approved=True)
        self.assertEqual((g.source,g.kind),("free-monthly:2026-12","promotional"))
        self.assertIsNone(free_month(self.e,now=self.now,verified_free=False,trial_finished=True,approved=True))
