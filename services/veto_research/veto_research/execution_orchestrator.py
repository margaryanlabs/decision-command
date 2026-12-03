"""Internal single-attempt execution. No public route or default connection.

Approval and revalidation are trusted server responsibilities; this is not an
identity, consent, model attestation or entitlement issuer.
"""
from dataclasses import dataclass, asdict
from datetime import datetime, timezone
from .dispatch_store import Binding, DispatchStore
from .openrouter_execution import Dispatch, Receipt, Result, body_for, digest, execute
from .openrouter_streaming import stream_body_for, execute_stream
from .openrouter_reconciliation import authorization_digest
from .commercial_economy import allocated_external_cost, credits_for_cost


@dataclass(frozen=True)
class Approval:
    dispatch: Dispatch
    provider_name: str
    paid: bool
    streaming: bool
    valid_until_ms: int

    def fingerprint(self):
        return digest({"dispatch": authorization_digest(self.dispatch),
                       "provider_name": self.provider_name, "paid": self.paid,
                       "streaming": self.streaming, "valid_until_ms": self.valid_until_ms})


def run(*, env, client, connect, approval, text, clock_ms, revalidate,
        cancelled, emit):
    """One new reservation, one committed claim, no inference retry.

    revalidate must independently recheck authenticated actor, exact consent,
    model endpoint, mode, entitlement and price. DB claim does not make that
    external authorization atomic; production stays disabled until integrated.
    """
    if env.get("VETO_UHI_ORCHESTRATOR_ENABLED") != "true" or env.get("VETO_OPENROUTER_EXECUTION_ENABLED") != "true":
        return Result("DISABLED")
    if not isinstance(approval, Approval) or not isinstance(approval.dispatch, Dispatch):
        return Result("EXPORT_NOT_APPROVED")
    d = approval.dispatch
    if (type(approval.paid) is not bool or type(approval.streaming) is not bool
            or type(approval.valid_until_ms) is not int
            or not isinstance(approval.provider_name, str)
            or not 1 <= len(approval.provider_name) <= 180 or not approval.provider_name.strip()):
        return Result("EXPORT_NOT_APPROVED")
    if approval.streaming and env.get("VETO_OPENROUTER_STREAM_ENABLED") != "true":
        return Result("DISABLED")
    key = env.get("OPENROUTER_API_KEY", "")
    if not isinstance(key, str) or not key.strip():
        return Result("NOT_CONFIGURED")

    def fresh():
        now = clock_ms()
        return (type(now) is int and 0 < now < approval.valid_until_ms <= d.expires_ms
                and d.expires_ms - now <= 300000 and not cancelled()
                and revalidate(approval) is True)

    try:
        body = stream_body_for(d, text) if approval.streaming else body_for(d, text)
        if digest(body) != d.export_sha256 or not fresh():
            return Result("EXPORT_NOT_APPROVED")
        binding = Binding(d.actor, d.request_id, approval.fingerprint(), d.export_sha256)
        store = DispatchStore(connect, binding)
        expiry = datetime.fromtimestamp(d.expires_ms / 1000, timezone.utc)
    except Exception:
        return Result("EXPORT_NOT_APPROVED")
    try:
        reserved = store.authorize(d.reserved_credits, d.cap_microusd, approval.paid, expiry)
    except Exception:
        return Result("RECONCILIATION_REQUIRED")
    if reserved != "ready_new":
        return Result("DISPATCH_REPLAY_BLOCKED")

    claim_attempted = False
    claimed = False
    observed = None
    settled = False

    def claim(dispatch, body_hash):
        nonlocal claim_attempted, claimed
        if dispatch != d or body_hash != binding.body or not fresh():
            return False
        claim_attempted = True
        claimed = store.claim(body_hash, approval=True) is True
        return claimed

    def bind_generation(dispatch, gid):
        nonlocal observed
        if not claimed or dispatch != d:
            return False
        observed = gid
        return store.bind(gid)

    def uncertain(dispatch, gid):
        nonlocal observed
        if dispatch != d or not claim_attempted:
            raise ValueError("INVALID_UNCERTAINTY")
        observed = gid or observed
        store.uncertain(observed)

    def record(dispatch, receipt):
        nonlocal observed, settled
        if dispatch != d or not claimed or not isinstance(receipt, Receipt):
            raise ValueError("INVALID_RECEIPT")
        fields = asdict(receipt)
        fingerprint = fields.pop("sha256")
        actual = allocated_external_cost(receipt.inference_microusd,
            funded_microusd=d.funded_microusd, fee_microusd=d.funding_fee_microusd)
        if (receipt.model_id != d.model_id or receipt.provider != approval.provider_name
                or (observed is not None and observed != receipt.generation_id)
                or digest(fields) != fingerprint or actual != receipt.allocated_microusd
                or credits_for_cost(actual) != receipt.charged_credits):
            raise ValueError("INVALID_RECEIPT")
        observed = receipt.generation_id
        state = store.record(observed, receipt.charged_credits, actual, fingerprint)
        settled = state == "settled_new"
        return state

    try:
        args = dict(env=env, client=client, dispatch=d, text=text, now_ms=clock_ms(),
                    claim=claim, record=record, uncertain=uncertain,
                    expected_provider_name=approval.provider_name)
        result = (execute_stream(**args, bind_generation=bind_generation, emit=emit,
                                 cancelled=cancelled) if approval.streaming else execute(**args))
        if not claim_attempted:
            # Release only a known new, never-claimed reservation. SQL also checks state.
            if store.cancel_ready() != "cancelled_new":
                return Result("RECONCILIATION_REQUIRED")
            return result
        if result.state in ("GENERAL_RESPONSE", "INCOMPLETE_RESPONSE") and not settled:
            return Result("RECONCILIATION_REQUIRED", generation_id=observed)
        return result
    except Exception:
        # Lost claim/settlement acknowledgement is not permission to retry POST.
        # A durable claimed row remains available to reconciliation even if this fails.
        if claim_attempted:
            try:
                store.uncertain(observed)
            except Exception:
                pass
        return Result("RECONCILIATION_REQUIRED", generation_id=observed)
