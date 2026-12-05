"""Server-only activation reader. No browser input, provider call or grant."""
from uuid import UUID
import re
from .ai_entitlement_projection import Activation, PaymentProof, current_entitlement

ORDER = re.compile(r"vc_(plus|pro)_monthly_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
REVISION = re.compile(r"[0-9a-f]{64}")
KEYS = {"actor", "plan", "source", "order_id", "starts_ms", "ends_ms", "policy_revision"}


def read_current_entitlement(*, env, connect, actor, verify_actor, clock_ms):
    """Use the dedicated DB connection and reverify owner at both boundaries.

    The SQL function independently checks current identity, approval and exact
    billing proof. No limited-mode approval is inferred from the plan.
    """
    if env.get("VETO_UHI_ENTITLEMENT_READER_ENABLED") != "true":
        return None
    if not isinstance(actor, UUID) or not all(callable(x) for x in (connect, verify_actor, clock_ms)):
        return None
    try:
        owner = verify_actor()
        if not isinstance(owner, UUID) or owner != actor:
            return None
        with connect() as conn:
            if conn.autocommit is not False:
                return None
            row = conn.execute("select uhi_private.read_current_ai_activation(%s)", (actor,)).fetchone()
            if not isinstance(row, tuple) or len(row) != 1:
                return None
            snapshot = row[0]
        # Only use the projection after transaction completion.
        owner = verify_actor()
        if not isinstance(owner, UUID) or owner != actor or not isinstance(snapshot, dict) or set(snapshot) != KEYS:
            return None
        if snapshot["actor"] != str(actor):
            return None
        plan, source = snapshot["plan"], snapshot["source"]
        if type(plan) is not str or type(source) is not str:
            return None
        order, revision = snapshot["order_id"], snapshot["policy_revision"]
        start, end, now = snapshot["starts_ms"], snapshot["ends_ms"], clock_ms()
        if any(type(v) is not int for v in (start, end, now)) or not 0 < start <= now < end <= 253402300799000:
            return None
        if plan == "FREE":
            if source != "approved_ai_free" or order is not None or revision is not None:
                return None
            payment = None
        elif plan in ("PLUS", "PRO"):
            if (source != "approved_ai_monthly" or not isinstance(order, str)
                    or not ORDER.fullmatch(order) or not order.startswith("vc_"+plan.lower()+"_monthly_")
                    or not isinstance(revision, str) or not REVISION.fullmatch(revision)
                    or end-start > 32*86400000):
                return None
            payment = PaymentProof(actor, plan, order, start, end)
        else:
            return None
        activation = Activation(actor, plan, source, order, start, end, True, frozenset(), revision)
        return current_entitlement(actor=actor, verified_identity=True, activation=activation,
                                   payment=payment, now_ms=now)
    except Exception:
        # Ambiguous commit, unavailable identity or malformed DB data cannot
        # grant execution. No retry or fallback to caller-provided entitlement.
        return None
