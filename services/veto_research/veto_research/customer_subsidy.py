"""Trusted subsidy adapter; no enrollment, provider calls or automatic retries."""
from uuid import UUID


def grant_customer_subsidy(*, env, connect, actor, kind, verify_actor, abuse_approved):
    if env.get('VETO_UHI_SUBSIDY_ENABLED') != 'true':
        return 'disabled'
    if (not isinstance(actor, UUID) or not actor.int or kind not in ('welcome', 'free_monthly')
            or not callable(connect) or not callable(verify_actor)
            or not callable(abuse_approved)):
        return 'denied'
    def authorization():
        if env.get('VETO_UHI_SUBSIDY_ENABLED') != 'true':
            return 'disabled'
        try:
            owner = verify_actor()
            if not isinstance(owner, UUID) or owner != actor or abuse_approved(actor) is not True:
                return 'denied'
        except Exception:
            return 'denied'
        return 'allowed'

    status = authorization()
    if status != 'allowed':
        return status
    # A result is confirmed only after transaction commit. Exceptions propagate;
    # the caller must reconcile, not assume issuance or automatically retry.
    with connect() as conn:
        if conn.autocommit is not False:
            raise RuntimeError('TRANSACTION_REQUIRED')
        status = authorization()
        if status != 'allowed':
            return status
        row = conn.execute('select uhi_private.grant_customer_subsidy(%s,%s)',
                           (actor, kind)).fetchone()
        if (not isinstance(row, tuple) or len(row) != 1 or type(row[0]) is not str
                or row[0] not in ('disabled', 'denied', 'budget_unavailable',
                                  'granted_new', 'replay_granted')):
            raise RuntimeError('INVALID_DB_RESULT')
        result = row[0]
        # Abort before commit on observed authorization loss. This is not
        # atomic with external session or abuse-state changes.
        if result in ('granted_new', 'replay_granted') and authorization() != 'allowed':
            raise RuntimeError('SUBSIDY_AUTHORIZATION_LOST')
    return result
