"""Internal authenticated composition boundary; no public route or live wiring.

All loaders are trusted server dependencies. Never construct their projections
from browser claims. An authenticated session and a fresh entitlement are
required independently of the exact per-request export consent.
"""
from uuid import UUID
from .trusted_authorization import issue, still_valid
from .execution_orchestrator import run, StoragePermission
from .openrouter_execution import Dispatch, Result


def authenticated_run(*, env, client, connect, dispatch, text, depth, coverage,
                      streaming, clock_ms, verify_actor, load_projections,
                      cancelled, emit, storage=None, verify_storage=None):
    if env.get("VETO_UHI_AUTHENTICATED_RUNTIME_ENABLED") != "true":
        return Result("DISABLED")
    if not isinstance(dispatch, Dispatch):
        return Result("EXPORT_NOT_APPROVED")
    if not all(callable(fn) for fn in (verify_actor, load_projections, clock_ms, cancelled, emit)):
        return Result("EXPORT_NOT_APPROVED")

    identity_lost = False
    runtime_stopped = False

    def enabled():
        nonlocal runtime_stopped
        if env.get("VETO_UHI_AUTHENTICATED_RUNTIME_ENABLED") != "true":
            runtime_stopped = True
        return not runtime_stopped

    def owner():
        # A failed verification latches denial for this request. A subsequent
        # successful read cannot resurrect an in-flight delivery authorization.
        nonlocal identity_lost
        if identity_lost:
            return False
        try:
            actor = verify_actor()
            identity_lost = not isinstance(actor, UUID) or actor != dispatch.actor
        except Exception:
            identity_lost = True
        return not identity_lost

    def guarded_emit(event):
        # Keep draining bounded provider output for accounting, but never
        # deliver subsequent events after observed identity loss.
        if enabled() and owner():
            emit(event)

    def projections():
        if not enabled() or not owner():
            return None
        # Loader must independently obtain current AI entitlement, consent,
        # endpoint attestation and economy for this actor/request.
        p = load_projections(dispatch.actor, dispatch.request_id)
        if not enabled() or not isinstance(p, dict) or set(p) != {"economy", "entitlement", "consent", "endpoint"}:
            return None
        return dict(**p, dispatch=dispatch, text=text, depth=depth,
                    coverage=coverage, streaming=streaming, now_ms=clock_ms(), enabled=True)

    def storage_valid(permission):
        if not isinstance(permission, StoragePermission) or not callable(verify_storage):
            return False
        return (enabled() and owner() and permission.actor == dispatch.actor
                and permission.request == dispatch.request_id
                and verify_storage(permission) is True and enabled() and owner())

    try:
        initial = projections()
        approval = issue(**initial) if initial is not None else None
        if approval is None:
            return Result("EXPORT_NOT_APPROVED")
        if storage is not None and not storage_valid(storage):
            return Result("STORAGE_NOT_APPROVED")
    except Exception:
        return Result("EXPORT_NOT_APPROVED")

    def revalidate(previous):
        try:
            current = projections()
            return current is not None and still_valid(previous, **current)
        except Exception:
            return False

    result = run(env=env, client=client, connect=connect, approval=approval,
               text=text, clock_ms=clock_ms, revalidate=revalidate,
               cancelled=lambda: not enabled() or cancelled(), emit=guarded_emit, storage=storage,
               revalidate_storage=storage_valid if storage is not None else None)
    # Final delivery is independent of settlement. Never expose the answer,
    # receipt or generation identifier to an unverified session.
    if not owner():
        return Result("SESSION_REVOKED")
    if not enabled():
        # An attempt may already have incurred cost; do not advertise retry.
        return Result("RECONCILIATION_REQUIRED")
    return result
