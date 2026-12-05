import unittest
from datetime import datetime, timezone
from unittest.mock import Mock
from uuid import UUID
from veto_research.dispatch_store import Binding, DispatchStore, expire_ready_dispatches


class StoreTests(unittest.TestCase):
    def setUp(self):
        self.b = Binding(UUID(int=1), UUID(int=2), 'a'*64, 'b'*64)
        self.conn = Mock(autocommit=False)
        self.cursor = self.conn.execute.return_value
        self.cm = Mock()
        self.cm.__enter__ = Mock(return_value=self.conn)
        self.cm.__exit__ = Mock(return_value=False)
        self.connect = Mock(return_value=self.cm)
        self.store = DispatchStore(self.connect, self.b)

    def result(self, value):
        self.cursor.fetchone.return_value = (value,)

    def test_export_grant_exact_verified_consent(self):
        expiry=datetime.now(timezone.utc)
        for flag in (False, None, 1, "true"):
            self.assertFalse(self.store.grant_export(expiry,verified_explicit_consent=flag))
        self.connect.assert_not_called()
        self.result(True)
        self.assertTrue(self.store.grant_export(expiry,verified_explicit_consent=True))
        self.conn.execute.assert_called_once_with(
            'select uhi_private.grant_export_permission(%s,%s,%s,%s,%s)',
            (self.b.actor,self.b.request,self.b.authorization,self.b.body,expiry))

    def test_export_grant_invalid_expiry(self):
        with self.assertRaises(ValueError):
            self.store.grant_export(datetime(2026,12,4),verified_explicit_consent=True)
        self.connect.assert_not_called()

    def test_export_revocation_bound_to_request(self):
        self.result(True)
        self.assertTrue(self.store.revoke_export())
        self.conn.execute.assert_called_once_with(
            'select uhi_private.revoke_export_permission(%s,%s,%s)',
            (self.b.actor,self.b.request,self.b.authorization))

    def test_export_grant_commit_uncertain(self):
        self.result(True)
        self.cm.__exit__.side_effect=OSError("commit acknowledgement lost")
        with self.assertRaises(OSError):
            self.store.grant_export(datetime.now(timezone.utc),verified_explicit_consent=True)
        self.connect.assert_called_once()

    def test_claim_exact_body_and_approval(self):
        self.assertFalse(self.store.claim('c'*64, approval=True))
        self.assertFalse(self.store.claim(self.b.body, approval=1))
        self.connect.assert_not_called()
        self.result(True)
        self.assertTrue(self.store.claim(self.b.body, approval=True))
        self.conn.execute.assert_called_once_with('select uhi_private.claim_dispatch(%s,%s,%s,%s)',
            (self.b.actor,self.b.request,self.b.authorization,self.b.body))
        self.cm.__exit__.assert_called_once_with(None,None,None)

    def test_commit_failure_never_returns_claim_success(self):
        self.result(True)
        self.cm.__exit__.side_effect = OSError('commit acknowledgement lost')
        with self.assertRaises(OSError):self.store.claim(self.b.body,approval=True)
        self.connect.assert_called_once()

    def test_autocommit_forbidden(self):
        self.conn.autocommit = True
        with self.assertRaises(RuntimeError):self.store.claim(self.b.body,approval=True)
        self.conn.execute.assert_not_called()

    def test_unexpected_result_rejected(self):
        for row in (None, {'value':True}, (1,), ('true',), (True, False)):
            self.cursor.fetchone.return_value = row
            with self.assertRaises(RuntimeError):self.store.claim(self.b.body,approval=True)

    def test_reserve_couples_cost_and_credits(self):
        now=datetime.now(timezone.utc)
        with self.assertRaises(ValueError):self.store.authorize(1,1001,True,now)
        self.connect.assert_not_called()
        self.result('ready_new')
        self.assertEqual(self.store.authorize(2,1001,True,now,paid_order='vc_pro_monthly_12345678-1234-4123-8123-123456789abc',policy_revision='a'*64),'ready_new')

    def test_exact_paid_binding(self):
        now=datetime.now(timezone.utc)
        with self.assertRaises(ValueError):self.store.authorize(2,1000,True,now)
        with self.assertRaises(ValueError):self.store.authorize(2,1000,False,now,paid_order='vc_pro_monthly_12345678-1234-4123-8123-123456789abc',policy_revision='a'*64)
        self.connect.assert_not_called()
        self.result('ready_new')
        self.assertEqual(self.store.authorize(2,1000,True,now,paid_order='vc_pro_monthly_12345678-1234-4123-8123-123456789abc',policy_revision='a'*64),'ready_new')
        self.conn.execute.assert_called_once_with('select uhi_private.authorize_dispatch_bound(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)',
            (self.b.actor,self.b.request,self.b.authorization,self.b.body,2,1000,True,now,'vc_pro_monthly_12345678-1234-4123-8123-123456789abc','a'*64))

    def test_settlement_couples_cost_and_credits(self):
        with self.assertRaises(ValueError):self.store.record('gen-one',1,1001,'c'*64)
        self.connect.assert_not_called()
        self.result('settled_new')
        self.assertEqual(self.store.record('gen-one',2,1001,'c'*64),'settled_new')
        self.conn.execute.assert_called_once_with('select uhi_private.record_dispatch(%s,%s,%s,%s,%s,%s,%s)',
            (self.b.actor,self.b.request,self.b.authorization,'gen-one',2,1001,'c'*64))

    def test_generation_and_uncertainty(self):
        with self.assertRaises(ValueError):self.store.bind('bad')
        self.result(True)
        self.assertTrue(self.store.bind('gen-one'))
        self.result('uncertain')
        self.assertEqual(self.store.uncertain(None),'uncertain')

    def test_cancellation_after_claim_not_release(self):
        self.result('RECONCILIATION_REQUIRED')
        self.assertEqual(self.store.cancel_ready(),'RECONCILIATION_REQUIRED')

    def test_expiry_sweep_returns_only_committed_count(self):
        self.result(3)
        self.assertEqual(expire_ready_dispatches(self.connect, 5), 3)
        self.conn.execute.assert_called_once_with('select uhi_private.expire_ready_dispatches(%s)', (5,))
        self.cm.__exit__.assert_called_once_with(None,None,None)

    def test_expiry_sweep_invalid_limits(self):
        for limit in (0, 101, True, None, 1.0):
            with self.assertRaises(ValueError): expire_ready_dispatches(self.connect, limit)
        self.connect.assert_not_called()

    def test_expiry_sweep_rejects_invalid_db_result(self):
        for row in (None, (True,), (-1,), (6,), ('3',), (1, 2)):
            self.cursor.fetchone.return_value = row
            with self.assertRaises(RuntimeError): expire_ready_dispatches(self.connect, 5)

    def test_expiry_sweep_requires_transaction(self):
        self.conn.autocommit = True
        with self.assertRaises(RuntimeError): expire_ready_dispatches(self.connect)
        self.conn.execute.assert_not_called()

    def test_expiry_sweep_commit_failure_not_retried(self):
        self.result(1)
        self.cm.__exit__.side_effect = OSError('commit acknowledgement lost')
        with self.assertRaises(OSError): expire_ready_dispatches(self.connect)
        self.connect.assert_called_once()
        self.conn.execute.assert_called_once()

if __name__ == '__main__': unittest.main()
