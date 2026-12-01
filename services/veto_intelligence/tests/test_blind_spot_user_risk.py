import unittest
from dataclasses import replace
from datetime import datetime, timedelta, UTC
from veto_intelligence.decision_object import TradeProposal, Direction
from veto_intelligence.user_risk import UserRiskContext, proposal_fingerprint
from veto_intelligence.blind_spot_user_risk import review

NOW = datetime(2026,12,1,0,0,tzinfo=UTC)
P = TradeProposal('BTCUSDT',Direction.LONG,100,95,110,1000,10000,'1h')
CTX = UserRiskContext('owner-a',proposal_fingerprint(P),NOW,'private-ref','policy-v1',True,0,3,0,2,1000,2000)


def run(context=CTX, principal='owner-a', proposal=P, now=NOW):
    return review(context,principal_id=principal,proposal=proposal,now=now)


class UserRiskTests(unittest.TestCase):
    def test_only_user_limits_pass(self):
        r=run();self.assertEqual(r['state'],'USER_LIMITS_ONLY_PASSED')
        self.assertEqual(r['decision'],'WAIT');self.assertFalse(r['grants_execution_authority'])
        self.assertEqual(r['risk_firewall_status'],'NOT_EVALUATED')

    def test_all_four_limits(self):
        r=run(replace(CTX,trades_today=3,daily_loss_pct=2,max_notional_usd=999,cooldown_until=NOW+timedelta(seconds=1)))
        self.assertEqual(r['state'],'USER_LIMIT_BLOCKED')
        self.assertEqual(set(r['reason_codes']),{'USER_DAILY_TRADE_LIMIT','USER_DAILY_LOSS_LIMIT','USER_POSITION_SIZE_LIMIT','USER_COOLDOWN_ACTIVE'})

    def test_cross_owner(self):
        self.assertEqual(run(principal='owner-b')['state'],'UNAVAILABLE')

    def test_changed_proposal(self):
        self.assertEqual(run(proposal=replace(P,stop=94))['state'],'UNAVAILABLE')

    def test_time_boundary(self):
        self.assertEqual(run(now=NOW+timedelta(seconds=120))['state'],'USER_LIMITS_ONLY_PASSED')
        for t in (NOW+timedelta(seconds=121),NOW-timedelta(seconds=1),NOW.replace(tzinfo=None)):
            self.assertEqual(run(now=t)['state'],'UNAVAILABLE')

    def test_missing_and_incomplete(self):
        for c in (None,{},replace(CTX,complete=False),replace(CTX,source_reference='')):
            self.assertEqual(run(c)['state'],'UNAVAILABLE')

    def test_invalid_numbers(self):
        for n in (float('nan'),float('inf'),True,-1,0):
            self.assertEqual(run(proposal=replace(P,position_size=n))['state'],'UNAVAILABLE')

    def test_no_private_fields(self):
        r=run();self.assertEqual(set(r),{'version','state','reason_codes','risk_firewall_status','decision','grants_execution_authority'})
        self.assertNotIn('owner-a',str(r));self.assertNotIn('private-ref',str(r))


if __name__=='__main__':unittest.main()
