import unittest
from unittest.mock import Mock
from uuid import UUID
from veto_research.customer_subsidy import grant_customer_subsidy


class SubsidyTests(unittest.TestCase):
    def setUp(self):
        self.actor = UUID(int=1)
        self.conn = Mock(autocommit=False)
        self.cm = Mock()
        self.cm.__enter__ = Mock(return_value=self.conn)
        self.cm.__exit__ = Mock(return_value=False)
        self.connect = Mock(return_value=self.cm)
        self.args = dict(env={'VETO_UHI_SUBSIDY_ENABLED':'true'}, connect=self.connect,
                         actor=self.actor, kind='free_monthly',
                         verify_actor=Mock(return_value=self.actor),
                         abuse_approved=Mock(return_value=True))
    def call(self, **kw):
        return grant_customer_subsidy(**dict(self.args, **kw))
    def result(self, value):
        self.conn.execute.return_value.fetchone.return_value = (value,)
    def test_disabled(self):
        self.assertEqual(self.call(env={}), 'disabled')
        self.connect.assert_not_called()
    def test_wrong_identity_or_kind(self):
        for kw in (dict(verify_actor=lambda: UUID(int=2)), dict(actor='forged'),
                   dict(kind='purchased'), dict(verify_actor=lambda: str(self.actor))):
            self.assertEqual(self.call(**kw), 'denied')
        self.connect.assert_not_called()
    def test_abuse_check_strict(self):
        for value in (False, None, 1, 'true'):
            self.assertEqual(self.call(abuse_approved=lambda actor:value), 'denied')
        self.connect.assert_not_called()
    def test_failed_identity_source(self):
        self.args['verify_actor'].side_effect = OSError('unavailable')
        self.assertEqual(self.call(), 'denied')
        self.connect.assert_not_called()
    def test_exact_grant_after_commit(self):
        self.result('granted_new')
        self.assertEqual(self.call(kind='welcome'), 'granted_new')
        self.conn.execute.assert_called_once_with('select uhi_private.grant_customer_subsidy(%s,%s)',
                                                  (self.actor,'welcome'))
        self.cm.__exit__.assert_called_once_with(None,None,None)
    def test_replay_and_budget_states(self):
        for state in ('replay_granted','budget_unavailable','disabled','denied'):
            self.result(state)
            self.assertEqual(self.call(), state)
    def test_lost_commit_no_retry(self):
        self.result('granted_new')
        self.cm.__exit__.side_effect = OSError('acknowledgement lost')
        with self.assertRaises(OSError): self.call()
        self.connect.assert_called_once()
        self.conn.execute.assert_called_once()
    def test_invalid_response(self):
        for row in (None, (True,), ('unknown',), ('granted_new', 1)):
            self.conn.execute.return_value.fetchone.return_value = row
            with self.assertRaises(RuntimeError): self.call()
    def test_autocommit_denied(self):
        self.conn.autocommit = True
        with self.assertRaises(RuntimeError): self.call()
        self.conn.execute.assert_not_called()
    def test_owner_revoked_before_sql(self):
        self.args['verify_actor'].side_effect = [self.actor, None]
        self.result('granted_new')
        self.assertEqual(self.call(), 'denied')
        self.conn.execute.assert_not_called()
    def test_abuse_revoked_before_sql(self):
        self.args['abuse_approved'].side_effect = [True, False]
        self.result('granted_new')
        self.assertEqual(self.call(), 'denied')
        self.conn.execute.assert_not_called()
    def test_flag_disabled_before_sql(self):
        def connect():
            self.args['env'].clear()
            return self.cm
        self.result('granted_new')
        self.assertEqual(self.call(connect=connect), 'disabled')
        self.conn.execute.assert_not_called()
    def test_owner_revoked_after_sql(self):
        self.args['verify_actor'].side_effect = [self.actor, self.actor, None]
        self.result('granted_new')
        with self.assertRaisesRegex(RuntimeError, 'SUBSIDY_AUTHORIZATION_LOST'): self.call()
        self.assertIs(self.cm.__exit__.call_args.args[0], RuntimeError)
        self.conn.execute.assert_called_once()
    def test_abuse_revoked_after_sql(self):
        self.args['abuse_approved'].side_effect = [True, True, False]
        self.result('granted_new')
        with self.assertRaisesRegex(RuntimeError, 'SUBSIDY_AUTHORIZATION_LOST'): self.call()
        self.assertIs(self.cm.__exit__.call_args.args[0], RuntimeError)
    def test_flag_disabled_after_sql(self):
        def fetchone():
            self.args['env'].clear()
            return ('granted_new',)
        self.conn.execute.return_value.fetchone.side_effect = fetchone
        with self.assertRaisesRegex(RuntimeError, 'SUBSIDY_AUTHORIZATION_LOST'): self.call()
        self.assertIs(self.cm.__exit__.call_args.args[0], RuntimeError)
    def test_zero_actor_rejected(self):
        actor = UUID(int=0)
        self.result('granted_new')
        self.assertEqual(self.call(actor=actor, verify_actor=lambda:actor), 'denied')
        self.connect.assert_not_called()
