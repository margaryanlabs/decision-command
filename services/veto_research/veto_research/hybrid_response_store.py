"""Private response recovery adapter; never invokes an inference provider."""
from datetime import datetime, timezone
from uuid import UUID
from .dispatch_store import Binding, amount, generation, HASH


class HybridResponseStore:
    def __init__(self, connect, binding):
        if not callable(connect) or not isinstance(binding, Binding):
            raise ValueError('INVALID_STORE')
        self.connect, self.binding = connect, binding

    def _call(self, sql, args, validate):
        with self.connect() as conn:
            if conn.autocommit is not False:
                raise RuntimeError('TRANSACTION_REQUIRED')
            row = conn.execute(sql, args).fetchone()
            if not isinstance(row, tuple) or len(row) != 1 or not validate(row[0]):
                raise RuntimeError('INVALID_DB_RESULT')
            result = row[0]
        return result

    def grant(self, *, conversation, locale, revision, write_until, retain_until, verified_storage_consent):
        """Trusted server only; retention is an explicit policy input, not a default."""
        if (verified_storage_consent is not True or not isinstance(conversation, UUID)
                or locale not in ('ru', 'en') or not isinstance(revision, str)
                or not HASH.fullmatch(revision)):
            raise ValueError('STORAGE_NOT_APPROVED')
        for expiry in (write_until, retain_until):
            if not isinstance(expiry, datetime) or expiry.tzinfo is None or expiry.utcoffset() is None:
                raise ValueError('INVALID_STORAGE_EXPIRY')
        if retain_until < write_until:
            raise ValueError('INVALID_STORAGE_EXPIRY')
        b = self.binding
        return self._call('select uhi_private.grant_storage_permission(%s,%s,%s,%s,%s,%s,%s,%s)',
            (b.actor,b.request,b.authorization,conversation,locale,revision,
             write_until.astimezone(timezone.utc),retain_until.astimezone(timezone.utc)),
            lambda v:type(v) is bool)

    def record(self, *, conversation, locale, answer, gid, credits, cost, receipt, storage_approved):
        if storage_approved is not True or not isinstance(conversation, UUID) or locale not in ('ru', 'en'):
            raise ValueError('STORAGE_NOT_APPROVED')
        if not isinstance(answer, str) or not answer.strip() or len(answer) > 100000 or '\x00' in answer:
            raise ValueError('INVALID_ANSWER')
        if len(answer.encode('utf-8')) > 400000:
            raise ValueError('INVALID_ANSWER')
        amount(cost); amount(credits, 0, 10**9)
        if credits != (cost+999)//1000 or not isinstance(receipt, str) or not HASH.fullmatch(receipt):
            raise ValueError('INVALID_RECEIPT')
        b = self.binding
        return self._call('select uhi_private.record_hybrid_response(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)',
            (b.actor,b.request,b.authorization,generation(gid),credits,cost,receipt,conversation,locale,answer),
            lambda v: type(v) is str and v in ('settled_new','replay_settled','response_unavailable','reconciliation_required'))

    def recover(self, conversation, *, read_approved):
        if read_approved is not True or not isinstance(conversation, UUID):
            raise ValueError('READ_NOT_APPROVED')
        b = self.binding
        return self._call('select uhi_private.read_hybrid_response(%s,%s,%s,%s)',
            (b.actor,b.request,b.authorization,conversation),
            lambda v: v is None or (isinstance(v,str) and bool(v.strip()) and len(v)<=100000))

    def forget(self, conversation, *, deletion_approved):
        if deletion_approved is not True or not isinstance(conversation, UUID):
            raise ValueError('DELETE_NOT_APPROVED')
        b = self.binding
        return self._call('select uhi_private.delete_hybrid_response(%s,%s,%s,%s)',
            (b.actor,b.request,b.authorization,conversation),lambda v:type(v) is bool)
