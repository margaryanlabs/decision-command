"""Private response recovery adapter; never invokes an inference provider."""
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
