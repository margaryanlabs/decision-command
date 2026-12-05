"""Explicit trusted paid-term adapter. No scheduler, checkout or provider calls."""
from datetime import datetime, timezone
import re
from uuid import UUID
from .ai_entitlement_projection import PaymentProof

ORDER = re.compile(r"vc_(plus|pro)_monthly_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
REVISION = re.compile(r"[0-9a-f]{64}")


class PaidLifecycle:
    def __init__(self, connect):
        if not callable(connect):
            raise ValueError("INVALID_CONNECTION")
        self.connect = connect

    def _call(self, sql, args, allowed):
        with self.connect() as conn:
            if conn.autocommit is not False:
                raise RuntimeError("TRANSACTION_REQUIRED")
            row = conn.execute(sql, args).fetchone()
            if (not isinstance(row, tuple) or len(row) != 1
                    or type(row[0]) is not str or row[0] not in allowed):
                raise RuntimeError("INVALID_DB_RESULT")
            result = row[0]
        return result

    def activate(self, proof, revision):
        # A typed proof is not proof provenance. The caller must independently
        # verify current payment and identity; SQL owner approval is also needed.
        if (not isinstance(proof, PaymentProof) or not isinstance(proof.actor, UUID)
                or proof.plan not in ("PLUS", "PRO") or not isinstance(proof.order_id, str)
                or not ORDER.fullmatch(proof.order_id)
                or not proof.order_id.startswith("vc_"+proof.plan.lower()+"_monthly_")
                or not isinstance(revision, str) or not REVISION.fullmatch(revision)
                or type(proof.starts_ms) is not int or type(proof.ends_ms) is not int
                or not 0 < proof.starts_ms < proof.ends_ms <= 253402300799000
                or proof.ends_ms-proof.starts_ms > 32*86400000):
            raise ValueError("INVALID_PAID_PROOF")
        start = datetime.fromtimestamp(proof.starts_ms/1000, timezone.utc)
        end = datetime.fromtimestamp(proof.ends_ms/1000, timezone.utc)
        return self._call("select uhi_private.activate_paid_term(%s,%s,%s,%s,%s,%s)",
            (proof.actor,proof.order_id,proof.plan,start,end,revision),
            ("activated_new","replay_active","disabled","denied","overlap"))

    def revoke(self, actor, order_id, *, verified_refund):
        # This is an assertion from the trusted refund reconciler only.
        if (verified_refund is not True or not isinstance(actor, UUID)
                or not isinstance(order_id, str) or not ORDER.fullmatch(order_id)):
            raise ValueError("INVALID_REFUND_PROOF")
        return self._call("select uhi_private.revoke_paid_term(%s,%s)",
            (actor,order_id), ("revoked_new","replay_revoked","denied"))
