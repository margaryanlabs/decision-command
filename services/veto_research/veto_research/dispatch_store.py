"""Private consumer DB transaction adapter. No connection to Genesis or default DSN.

The caller supplies a dedicated psycopg-style connection factory and trusted
authorization. This module never admits a model, grants credits or calls HTTP.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
import re
from uuid import UUID

HASH = re.compile(r"[0-9a-f]{64}")
GEN = re.compile(r"gen-[A-Za-z0-9_-]{1,180}")


@dataclass(frozen=True)
class Binding:
    actor: UUID
    request: UUID
    authorization: str
    body: str

    def __post_init__(self):
        if not isinstance(self.actor, UUID) or not isinstance(self.request, UUID):
            raise ValueError("INVALID_IDENTITY")
        for h in (self.authorization, self.body):
            if not isinstance(h, str) or not HASH.fullmatch(h):
                raise ValueError("INVALID_DIGEST")


def amount(value, minimum=0, maximum=10**12):
    if type(value) is not int or not minimum <= value <= maximum:
        raise ValueError("INVALID_AMOUNT")
    return value


def generation(value):
    if not isinstance(value, str) or not GEN.fullmatch(value):
        raise ValueError("INVALID_GENERATION")
    return value


class DispatchStore:
    def __init__(self, connect, binding):
        if not callable(connect) or not isinstance(binding, Binding):
            raise ValueError("INVALID_STORE")
        self.connect = connect
        self.binding = binding

    def _call(self, sql, extra, allowed):
        b = self.binding
        # No success result can escape before __exit__ commits successfully.
        # Connection factory MUST implement transaction-on-exit, no autocommit.
        with self.connect() as conn:
            if conn.autocommit is not False:
                raise RuntimeError("TRANSACTION_REQUIRED")
            row = conn.execute(sql, (b.actor, b.request, b.authorization, *extra)).fetchone()
            if not isinstance(row, tuple) or len(row) != 1:
                raise RuntimeError("INVALID_DB_RESULT")
            value = row[0]
            if not any(type(value) is type(a) and value == a for a in allowed):
                raise RuntimeError("INVALID_DB_RESULT")
        return value

    def authorize(self, credits, cap, paid, expires, *, paid_order=None, policy_revision=None):
        amount(credits, 1, 10000000)
        amount(cap, 1)
        if credits < (cap + 999)//1000 or type(paid) is not bool:
            raise ValueError("INVALID_RESERVATION")
        if not isinstance(expires, datetime) or expires.tzinfo is None or expires.utcoffset() is None:
            raise ValueError("INVALID_EXPIRY")
        if paid:
            if (not isinstance(paid_order, str)
                    or not re.fullmatch(r"vc_(plus|pro)_monthly_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", paid_order)
                    or not isinstance(policy_revision, str) or not HASH.fullmatch(policy_revision)):
                raise ValueError("INVALID_PAID_TERM")
        elif paid_order is not None or policy_revision is not None:
            raise ValueError("INVALID_PAID_TERM")
        return self._call("select uhi_private.authorize_dispatch_bound(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
            (self.binding.body, credits, cap, paid, expires.astimezone(timezone.utc), paid_order, policy_revision),
            ("ready_new", "replay_ready", "replay_claimed", "replay_uncertain", "replay_settled", "replay_over_cap", "replay_cancelled"))

    def grant_export(self, expires, *, verified_explicit_consent):
        # This flag is a trusted server assertion, never a client parameter.
        if verified_explicit_consent is not True:
            return False
        if not isinstance(expires, datetime) or expires.tzinfo is None or expires.utcoffset() is None:
            raise ValueError("INVALID_EXPIRY")
        return self._call("select uhi_private.grant_export_permission(%s,%s,%s,%s,%s)",
            (self.binding.body, expires.astimezone(timezone.utc)), (True, False))

    def revoke_export(self):
        return self._call("select uhi_private.revoke_export_permission(%s,%s,%s)", (), (True, False))

    def claim(self, body, *, approval):
        if body != self.binding.body or approval is not True:
            return False
        return self._call("select uhi_private.claim_dispatch(%s,%s,%s,%s)", (body,), (True, False))

    def bind(self, gid):
        return self._call("select uhi_private.bind_generation(%s,%s,%s,%s)", (generation(gid),), (True, False))

    def uncertain(self, gid=None):
        return self._call("select uhi_private.mark_uncertain(%s,%s,%s,%s)",
            (generation(gid) if gid is not None else None,), ("uncertain", "settled", "over_cap"))

    def record(self, gid, credits, cost, receipt):
        amount(cost)
        amount(credits, 0, 10**9)
        if credits != (cost + 999)//1000 or not isinstance(receipt, str) or not HASH.fullmatch(receipt):
            raise ValueError("INVALID_SETTLEMENT")
        return self._call("select uhi_private.record_dispatch(%s,%s,%s,%s,%s,%s,%s)",
            (generation(gid), credits, cost, receipt), ("settled_new", "replay_settled", "reconciliation_required"))

    def cancel_ready(self):
        return self._call("select uhi_private.cancel_ready_dispatch(%s,%s,%s)", (),
            ("cancelled_new", "replay_cancelled", "RECONCILIATION_REQUIRED"))


def expire_ready_dispatches(connect, limit=100):
    """Explicit maintenance only; no scheduler, provider call or automatic retry."""
    if not callable(connect):
        raise ValueError("INVALID_STORE")
    amount(limit, 1, 100)
    with connect() as conn:
        if conn.autocommit is not False:
            raise RuntimeError("TRANSACTION_REQUIRED")
        row = conn.execute("select uhi_private.expire_ready_dispatches(%s)", (limit,)).fetchone()
        if (not isinstance(row, tuple) or len(row) != 1 or type(row[0]) is not int
                or not 0 <= row[0] <= limit):
            raise RuntimeError("INVALID_DB_RESULT")
        released = row[0]
    return released
