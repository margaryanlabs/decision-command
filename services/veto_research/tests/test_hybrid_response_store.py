import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock
from uuid import UUID
from veto_research.dispatch_store import Binding
from veto_research.hybrid_response_store import HybridResponseStore

class ResponseTests(unittest.TestCase):
    def setUp(self):
        self.b=Binding(UUID(int=1),UUID(int=2),'a'*64,'b'*64)
        self.conn=MagicMock(autocommit=False)
        self.cm=MagicMock();self.cm.__enter__.return_value=self.conn
        self.connect=MagicMock(return_value=self.cm)
        self.store=HybridResponseStore(self.connect,self.b)
        self.c=UUID(int=3)
        self.args=dict(conversation=self.c,locale='ru',answer='Ответ',gid='gen-one',credits=2,cost=1001,receipt='c'*64,storage_approved=True)
    def value(self,v):self.conn.execute.return_value.fetchone.return_value=(v,)
    def grant_args(self):
        expiry=datetime.now(timezone.utc)+timedelta(minutes=2)
        return dict(conversation=self.c,locale='ru',revision='d'*64,write_until=expiry,
            retain_until=expiry+timedelta(days=1),verified_storage_consent=True)
    def test_grant_exact_scope(self):
        args=self.grant_args();self.value(True)
        self.assertTrue(self.store.grant(**args))
        self.conn.execute.assert_called_once_with(
            'select uhi_private.grant_storage_permission(%s,%s,%s,%s,%s,%s,%s,%s)',
            (self.b.actor,self.b.request,self.b.authorization,self.c,'ru','d'*64,
             args['write_until'],args['retain_until']))
    def test_grant_rejects_unverified_and_wrong_scope(self):
        for changes in (dict(verified_storage_consent=False),dict(verified_storage_consent=1),
                        dict(conversation='wrong'),dict(locale='xx'),dict(revision='bad')):
            with self.assertRaises(ValueError):self.store.grant(**dict(self.grant_args(),**changes))
        self.connect.assert_not_called()
    def test_grant_rejects_retention_errors(self):
        args=self.grant_args()
        for changes in (dict(write_until=datetime(2026,12,4)),
                        dict(retain_until=args['write_until']-timedelta(seconds=1))):
            with self.assertRaises(ValueError):self.store.grant(**dict(args,**changes))
        self.connect.assert_not_called()
    def test_grant_denial_and_commit_failure(self):
        self.value(False);self.assertFalse(self.store.grant(**self.grant_args()))
        self.value(True);self.cm.__exit__.side_effect=OSError('commit acknowledgement lost')
        with self.assertRaises(OSError):self.store.grant(**self.grant_args())
        self.assertEqual(self.connect.call_count,2)
    def test_grant_rejects_non_boolean_db_reply(self):
        self.value(1)
        with self.assertRaises(RuntimeError):self.store.grant(**self.grant_args())
    def test_record_exact_binding(self):
        self.value('settled_new');self.assertEqual(self.store.record(**self.args),'settled_new')
        self.conn.execute.assert_called_once_with('select uhi_private.record_hybrid_response(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)',(self.b.actor,self.b.request,self.b.authorization,'gen-one',2,1001,'c'*64,self.c,'ru','Ответ'))
    def test_no_consent_no_db(self):
        with self.assertRaises(ValueError):self.store.record(**dict(self.args,storage_approved=False))
        self.connect.assert_not_called()
    def test_receipt_and_text_validation(self):
        for kw in [dict(credits=1),dict(receipt='bad'),dict(answer=' '),dict(answer='\x00'),dict(locale='xx')]:
            with self.assertRaises(ValueError):self.store.record(**dict(self.args,**kw))
        self.connect.assert_not_called()
    def test_commit_failure(self):
        self.value('settled_new');self.cm.__exit__.side_effect=OSError()
        with self.assertRaises(OSError):self.store.record(**self.args)
    def test_recover_without_inference(self):
        self.value('Ответ');self.assertEqual(self.store.recover(self.c,read_approved=True),'Ответ')
        self.conn.execute.assert_called_once_with('select uhi_private.read_hybrid_response(%s,%s,%s,%s)',(self.b.actor,self.b.request,self.b.authorization,self.c))
    def test_missing_or_deleted_response(self):
        self.value(None);self.assertIsNone(self.store.recover(self.c,read_approved=True))
        self.value('response_unavailable');self.assertEqual(self.store.record(**self.args),'response_unavailable')
    def test_read_and_delete_require_approval(self):
        with self.assertRaises(ValueError):self.store.recover(self.c,read_approved=False)
        with self.assertRaises(ValueError):self.store.forget(self.c,deletion_approved=False)
        self.connect.assert_not_called()
    def test_forget_only_text(self):
        self.value(True);self.assertTrue(self.store.forget(self.c,deletion_approved=True))
        self.conn.execute.assert_called_once_with('select uhi_private.delete_hybrid_response(%s,%s,%s,%s)',(self.b.actor,self.b.request,self.b.authorization,self.c))
    def test_autocommit_denied(self):
        self.conn.autocommit=True
        with self.assertRaises(RuntimeError):self.store.record(**self.args)
        self.conn.execute.assert_not_called()
