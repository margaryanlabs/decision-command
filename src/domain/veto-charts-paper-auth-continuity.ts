/**
 * Consumer VETO Charts Paper session continuity.
 *
 * Only an authenticated owner-ID change revokes the visible private ledger.
 * A TOKEN_REFRESHED / INITIAL_SESSION / USER_UPDATED notification for the
 * SAME owner does not mean that their already-recorded paper runs vanished.
 *
 * This is a client UI isolation guard, not an authorization grant.
 * Supabase server RLS and getUser() identity rechecks remain mandatory.
 */
export type VetoPaperSessionAction="KEEP"|"REVOKE";
export function vetoPaperSessionAction(
  previousOwnerId:string|null,
  event:string,
  incomingOwnerId:string|null,
):VetoPaperSessionAction {
  // Never trust a non-null session payload on an explicit sign-out.
  const nextOwnerId=event==="SIGNED_OUT"?null:incomingOwnerId;
  return nextOwnerId===previousOwnerId?"KEEP":"REVOKE";
}
