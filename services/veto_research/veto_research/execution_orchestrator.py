"""Internal single-attempt execution. No public route or default connection.

Approval and revalidation are trusted server responsibilities; this is not an
identity, consent, model attestation or entitlement issuer.
"""
from dataclasses import dataclass, asdict
from datetime import datetime, timezone
from uuid import UUID
import re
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
    paid_order_id: str | None = None
    paid_policy_revision: str | None = None

    def fingerprint(self):
        return digest({"dispatch": authorization_digest(self.dispatch),
                       "provider_name": self.provider_name, "paid": self.paid,
                       "streaming": self.streaming, "valid_until_ms": self.valid_until_ms,
                       "paid_order_id": self.paid_order_id, "paid_policy_revision": self.paid_policy_revision})


@dataclass(frozen=True)
class StoragePermission:
    actor: UUID
    request: UUID
    conversation: UUID
    locale: str
    consent_revision: str
    write_until_ms: int
    retain_until_ms: int


def response_binding(approval, storage):
    d = approval.dispatch
    if (not isinstance(storage, StoragePermission) or storage.actor != d.actor
            or storage.request != d.request_id or not isinstance(storage.conversation, UUID)
            or storage.locale not in ('ru', 'en') or not isinstance(storage.consent_revision, str)
            or not re.fullmatch(r'[0-9a-f]{64}', storage.consent_revision)
            or type(storage.write_until_ms) is not int or type(storage.retain_until_ms) is not int
            or not 0 < storage.write_until_ms <= d.expires_ms
            or not storage.write_until_ms <= storage.retain_until_ms <= 253402300799000):
        raise ValueError('INVALID_STORAGE_PERMISSION')
    fingerprint = digest({'approval': approval.fingerprint(), 'conversation': str(storage.conversation),
                          'locale': storage.locale, 'storage_revision': storage.consent_revision,
                          'write_until_ms': storage.write_until_ms, 'retain_until_ms': storage.retain_until_ms})
    return Binding(d.actor, d.request_id, fingerprint, d.export_sha256)


def run(*, env, client, connect, approval, text, clock_ms, revalidate,
        cancelled, emit, storage=None, revalidate_storage=None):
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
            or (approval.paid and (not isinstance(approval.paid_order_id, str)
                or not re.fullmatch(r'vc_(plus|pro)_monthly_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}', approval.paid_order_id)
                or not isinstance(approval.paid_policy_revision, str)
                or not re.fullmatch(r'[0-9a-f]{64}', approval.paid_policy_revision)))
            or (not approval.paid and (approval.paid_order_id is not None or approval.paid_policy_revision is not None))
            or not isinstance(approval.provider_name, str)
            or not 1 <= len(approval.provider_name) <= 180 or not approval.provider_name.strip()):
        return Result("EXPORT_NOT_APPROVED")
    if approval.streaming and env.get("VETO_OPENROUTER_STREAM_ENABLED") != "true":
        return Result("DISABLED")
    key = env.get("OPENROUTER_API_KEY", "")
    if not isinstance(key, str) or not key.strip():
        return Result("NOT_CONFIGURED")

    if storage is not None and (env.get('VETO_UHI_RESPONSE_STORAGE_ENABLED') != 'true'
                                or not callable(revalidate_storage)):
        return Result('STORAGE_NOT_APPROVED')

    def storage_valid():
        return storage is None or (clock_ms() < storage.write_until_ms
                                   and revalidate_storage(storage) is True)

    def live():
        now = clock_ms()
        return (env.get("VETO_UHI_ORCHESTRATOR_ENABLED") == "true"
                and env.get("VETO_OPENROUTER_EXECUTION_ENABLED") == "true"
                and (not approval.streaming or env.get("VETO_OPENROUTER_STREAM_ENABLED") == "true")
                and (storage is None or env.get("VETO_UHI_RESPONSE_STORAGE_ENABLED") == "true")
                and type(now) is int and 0 < now < approval.valid_until_ms <= d.expires_ms
                and d.expires_ms - now <= 300000 and cancelled() is False)

    def fresh():
        # Revalidation may block on remote authority. Recheck the local
        # deadline, switches and cancellation after it completes.
        return live() and revalidate(approval) is True and storage_valid() and live()

    try:
        body = stream_body_for(d, text) if approval.streaming else body_for(d, text)
        if digest(body) != d.export_sha256 or not fresh():
            return Result("EXPORT_NOT_APPROVED")
        binding = (response_binding(approval, storage) if storage is not None else
                   Binding(d.actor, d.request_id, approval.fingerprint(), d.export_sha256))
        store = DispatchStore(connect, binding)
        response_store = None
        if storage is not None:
            from .hybrid_response_store import HybridResponseStore
            response_store = HybridResponseStore(connect, binding)
        expiry = datetime.fromtimestamp(d.expires_ms / 1000, timezone.utc)
        export_expiry = datetime.fromtimestamp(approval.valid_until_ms / 1000, timezone.utc)
        if storage is not None:
            write_expiry = datetime.fromtimestamp(storage.write_until_ms / 1000, timezone.utc)
            retention_expiry = datetime.fromtimestamp(storage.retain_until_ms / 1000, timezone.utc)
    except Exception:
        return Result("EXPORT_NOT_APPROVED")
    try:
        reserved = store.authorize(d.reserved_credits, d.cap_microusd, approval.paid, expiry,
                                   paid_order=approval.paid_order_id, policy_revision=approval.paid_policy_revision)
    except Exception:
        return Result("RECONCILIATION_REQUIRED")
    if reserved != "ready_new":
        return Result("DISPATCH_REPLAY_BLOCKED")

    claim_attempted = False
    cancel_attempted = False
    claimed = False
    claim_denied = False
    observed = None
    settled = False
    saved_answer = None
    storage_denied = False
    confirmed_receipt = None

    def claim(dispatch, body_hash):
        nonlocal claim_attempted, claimed, claim_denied
        if claim_attempted or dispatch != d or body_hash != binding.body or not fresh():
            return False
        claim_attempted = True
        decision = store.claim(body_hash, approval=True)
        claimed = decision is True
        claim_denied = decision is False
        if claimed and not live():
            # Claim has committed, but transport has not started. Preserve
            # its durable reconciliation state; never cancel_ready or retry.
            raise RuntimeError("POST_CLAIM_AUTHORITY_LOST")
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

    def record(dispatch, receipt, answer=None):
        nonlocal observed, settled, saved_answer, storage_denied, confirmed_receipt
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
        persist = False
        if response_store is not None and answer is not None:
            try:
                # Invalid text cannot prevent accounting for a verified receipt.
                # Match the storage adapter's constraints before the DB write;
                # never fall back to another settlement after an ambiguous write.
                persist = (isinstance(answer, str) and bool(answer.strip())
                           and len(answer) <= 100000 and '\x00' not in answer
                           and len(answer.encode('utf-8')) <= 400000
                           and storage_valid())
            except Exception:
                persist = False
        if persist:
            state = response_store.record(conversation=storage.conversation, locale=storage.locale,
                answer=answer, gid=observed, credits=receipt.charged_credits, cost=actual,
                receipt=fingerprint, storage_approved=True)
            if state == 'settled_new':
                saved_answer = answer
        else:
            state = store.record(observed, receipt.charged_credits, actual, fingerprint)
        # The proposed storage RPC commits accounting even when text is denied.
        # This is a confirmed charge, not a reason to reconcile or redispatch.
        storage_denied = (state == 'response_unavailable' or
                          (response_store is not None and answer is not None and not persist
                           and state == 'settled_new'))
        settled = state == 'settled_new' or state == 'response_unavailable'
        if settled:
            confirmed_receipt = receipt
        return state

    try:
        # Both grants must commit before transport can attempt a claim. A denial
        # or lost grant acknowledgement is safe to release before any claim.
        grants_ok = fresh() and store.grant_export(export_expiry, verified_explicit_consent=True) is True
        if grants_ok and response_store is not None:
            grants_ok = fresh() and response_store.grant(conversation=storage.conversation,
                locale=storage.locale, revision=storage.consent_revision,
                write_until=write_expiry, retain_until=retention_expiry,
                verified_storage_consent=True) is True
        if not grants_ok:
            cancel_attempted = True
            if store.cancel_ready() != 'cancelled_new':
                return Result('RECONCILIATION_REQUIRED')
            return Result('DISPATCH_DENIED')
        args = dict(env=env, client=client, dispatch=d, text=text, now_ms=clock_ms(),
                    claim=claim, record=record, uncertain=uncertain,
                    expected_provider_name=approval.provider_name)
        if response_store is not None:
            args["record_response"] = record
        result = (execute_stream(**args, bind_generation=bind_generation, emit=emit,
                                 cancelled=cancelled) if approval.streaming else execute(**args))
        if not claim_attempted or claim_denied:
            # A definitive denial is not an ambiguous claim. SQL still guards release.
            cancel_attempted = True
            if store.cancel_ready() != "cancelled_new":
                return Result("RECONCILIATION_REQUIRED")
            return result
        if storage_denied and settled:
            return Result('RESPONSE_STORAGE_UNAVAILABLE', receipt=confirmed_receipt, generation_id=observed)
        if result.state in ("GENERAL_RESPONSE", "INCOMPLETE_RESPONSE") and not settled:
            return Result("RECONCILIATION_REQUIRED", generation_id=observed)
        if response_store is not None and result.state == 'GENERAL_RESPONSE':
            # Recheck persisted text and consent before final delivery. An in-flight
            # read or already emitted provisional SSE delta cannot be recalled.
            try:
                deliver = (saved_answer is not None and result.answer == saved_answer
                           and clock_ms() < storage.retain_until_ms
                           and revalidate_storage(storage) is True
                           and response_store.recover(storage.conversation, read_approved=True) == saved_answer)
            except Exception:
                deliver = False
            if not deliver:
                return Result('RESPONSE_STORAGE_UNAVAILABLE', receipt=confirmed_receipt, generation_id=observed)
        return result
    except Exception:
        # Lost claim/settlement acknowledgement is not permission to retry POST.
        # A durable claimed row remains available to reconciliation even if this fails.
        if claim_attempted and not claim_denied:
            try:
                store.uncertain(observed)
            except Exception:
                pass
        elif not cancel_attempted:
            # A transport/revalidation exception before any claim cannot have
            # dispatched inference. Release only the known new ready reservation.
            # Never retry a cancellation whose commit acknowledgement was lost.
            try:
                if store.cancel_ready() == "cancelled_new":
                    return Result("DISPATCH_DENIED")
            except Exception:
                pass
        return Result("RECONCILIATION_REQUIRED", generation_id=observed)
