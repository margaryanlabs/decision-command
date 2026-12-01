# VETO LABS — LABS-004/005 isolated development shell

Private, independent Node 22+ server, zero added dependencies, no public application imports. Run from labs/: npm run build; npm test; npm start. The entry point binds loopback only and denies all protected requests because the authoritative session-revocation adapter has not been approved or configured. Do not deploy it yet.

## Auth decision
Reuse the existing Charts server-side Supabase Auth verification pattern (release a9a2cf6de27505abe5bf2fa5bca1b009e0cab607, src/lib/veto-charts-auth.server.ts), not its implicit project or authorization scope. Explicit LABS_AUTH_ORIGIN, LABS_AUTH_PUBLISHABLE_KEY and LABS_FOUNDER_UUID (no values committed). Online provider verification, exact founder UUID, non-anonymous user, aal2, short token age and authoritative session check required. No email, frontend role, user_metadata, cookie, URL token or service-role key. Provider and session failure deny access. Existing public identity settings remain untouched. The provider verification adapter is implemented; active session authority is deliberately not implemented until approved isolated read-only access exists. No production fallback. See Supabase docs /guides/auth/sessions for session_id checks; online getUser alone does not guarantee immediate revocation.

## Scope
Server-rendered responsive bilingual read-only shell and narrow inventory projection. Data is explicitly dated historical metadata. No browser login, persistence, RLS, durable audit, external integration, sensitive action, billing or deployment. In-process rate limit is a local guard, not distributed ingress protection; audit output contains no bearer or identity and needs durable protected storage before preview. No cookies or state-changing endpoints in this tranche. Tests use synthetic identity and provider fixtures; never expose a mock authentication mode at startup.

## Preview HOLD gates
1. Confirm approved isolated identity provider, actual founder UUID and MFA enrollment without disclosing secrets.
2. Implement authoritative active-session check, session expiration/revocation and safe browser login (PKCE or approved SSO); verify two-user isolation and logout against real provider.
3. Add secure deployment ingress, durable audit, distributed limits, storage/RLS isolation and backup; validate public bundle and direct URL denial.
4. Full checkout, native test and browser/device acceptance; existing QA capacity and explicit release approval; no new paid resources or production changes.

This increment is implementation only; no hosted security acceptance. Research recovery remains partial.
