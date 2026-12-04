# VETO Charts V130 — Render full-stack integration QA and release gates

**Date:** November 11, 2026. **Status: ISOLATED QA ONLY / NOT PRODUCTION CERTIFIED.**

## Source / deployment

- V129 Command Center + Paper Dock: PR #762 / commit `c89b6713`.
- V124 Charts-only Nitro SSR owner APIs: PR #760 / commit `e01d199d`.
- V130 combines both lineages as a two-parent Git merge and adds strict
  browser project isolation. Review: PR #763.
- **Render QA:** https://veto-charts-v130-ssr-integration-qa.onrender.com
- **Render service:** `srv-dbq88iifngtc73cvm1fg`, Free Node, Frankfurt,
  manual deploys, no custom domain or automatic production rollout.
- Build: `npm run build:charts-v130-render-qa`. Start:
  `npm run start:charts-server-v124`.

Existing V109 static Charts, V124 SSR QA and V129 standalone QA services
remain intact. No production DNS, migrations, institutional clients,
real-order endpoints or paid plans changed.

## Verified Charts database facts — metadata only, no user rows exported

Connected **consumer** Supabase `zomtqhwbkzvgbaxfzxvs`: ACTIVE_HEALTHY.
Institutional Supabase `iabqsmenoiksrnyoxabz` was not used for this QA.

- 1 Auth user, 0 **personal** Paper runs, 3 **public researcher** Paper runs.
- 6 of 6 Paper storage tables have RLS enabled.
- `veto_chart_paper_dashboard()` checks `auth.uid()` and selects only
  `owner_user_id = current_user`. `veto_chart_paper_control` requires
  `auth.uid()`, and PAUSE/RESUME requires both owner ID and `NOT public_observer`.
- Audit, surveillance and evidence RPCs verify owner of a private run before
  reading its receipts. Public researcher RPCs deliberately return public
  observations only.
- The security advisor flags SECURITY DEFINER functions for review.
  Public observer callable functions are intentionally public, not by
  themselves evidence of a data leak. Functions have pinned empty search paths.
  Do not revoke production grants just to silence an advisor warning.

## V130 browser hardening

- Both browser and SSR must now accept **only** the exact Charts HTTPS
  `zomtqhwbkzvgbaxfzxvs.supabase.co` host.
- Reject institutional URL, `https://...` prefix tricks, alternate ports,
  extra paths, query/fragment, embedded credentials, secret tokens.
- No fallback to institutional environment variables or server service keys.
- Keep a single owner Paper RPC behind authenticated session checks and refuse
  stale heartbeats; live money execution stays disabled.

## QA scripts

```sh
npm ci --no-audit --no-fund
npm run test:charts-integration-v130
npm run build:charts-v130-render-qa
npm run start:charts-server-v124

# Public, non-destructive SSR endpoint check:
VETO_CHARTS_V130_QA_ORIGIN=https://veto-charts-v130-ssr-integration-qa.onrender.com \
  npm run qa:charts-server-v124
```

**Real two-user Paper access control is NOT verified yet**. The DB has one
real user and no private Paper run. When there are two disposable, independently
verified Charts user sessions, and user A has its own forward Paper run, a
secure QA terminal can execute this read-only test. Never paste JWTs into
chat, GitHub, Render build logs, or source code.

```sh
export VETO_CHARTS_QA_PUBLISHABLE_KEY="sb_publishable_..."
export VETO_CHARTS_QA_OWNER_JWT="<QA_OWNER_A_ACCESS_TOKEN>"
export VETO_CHARTS_QA_OTHER_JWT="<QA_OWNER_B_ACCESS_TOKEN>"
npm run qa:charts-paper-owner-v130
```

It validates two distinct Auth identities and A's private dashboard, checks B
cannot enumerate A's run, B cannot access A's evidence, audit or surveillance,
and confirms public researcher lists contain only public agents. It **does not**
call `veto_chart_paper_control` or modify user data.

The separate existing V123 SSR owner-receipt script must also demonstrate
A-own 200, B-foreign 404, unauthenticated 401, malformed 400 before granting
an SSR production go-ahead. Private Market Memory still requires a dedicated
Charts-only server credential and a separate policy review; no key was
configured or printed here.

## Hard no-go list

- Public synthetic QA success does not establish genuine OTP delivery.
- Owner memories still fail closed with no dedicated Charts service key.
- **No production cutover** before Render SSR and mobile real-session tests.
- No Paper-to-live-trading enablement, no automatic orders, no fake P&L.
- No cross-project access between consumer Charts and institutional Intelligence.

## V132 — real Auth smoke staging (login-only)
Separate Render staging uses the actual **public** publishable key for the
same pinned consumer Charts project. Unlike mock-only QA, this can request a
real OTP for an **already enrolled** account. Its frontend `VITE_VETO_CHARTS_EXISTING_USER_QA=true`
forces Login mode and `shouldCreateUser=false`; no signup button appears.
This is only a UI guard; anyone can call the public Supabase Auth REST API,
so it does **not** disable project-wide signup. No account creation is attempted.

**No automatic OTP email is sent by CI.** A trusted tester can initiate
an actual login in the isolated browser with their own email/code, then
verify session restore and private Paper reads. Never paste or log codes,
JWTs or real personal information into the developer chat.

Auth email-link redirect URLs must first be allowlisted by the project
administrator for the exact staging origin. The email-code route is
supported without clicking magic links. The Supabase email template must
be inspected before changing the currently configured eight-digit input.
Real two-owner authorization still needs distinct enrolled accounts and
an existing private Paper run. Until then: NOT_PRODUCTION_CERTIFIED.

## V133 — Account A/B UI race lock
Account profile/watchlist/entitlement refreshes now carry a monotonic
authentication generation, re-fetch the authoritative Charts Supabase user
AFTER completing database reads, and display rows only if the verified
owner ID and generation still match. Auth state events synchronously
revoke the old account view; network signout hides private cards before
awaiting the server. Timers and subscriptions are cancelled on unmount.
The UI guard supplements existing RLS; it is not an alternative to RLS.

## V133 — OTP email template lengths

The browser allows exactly six or eight numeric OTP digits: a standard
Supabase six-digit email template or a customized eight-digit template.
Seven-digit/malformed inputs remain disabled. Only the server verification
via auth.verifyOtp authenticates; this does not prove email delivery,
successful login or redirect allowlisting.

## V133 — Personal Paper Pulse A/B owner safety

Command Center Paper Pulse verifies the currently authenticated consumer
Charts user BOTH before and after its private dashboard RPC. If user A
signs out while a network response is pending, the response is rejected
and any prior equity is hidden immediately upon Auth state change.
Rows share the strict V129 validator; no unverified server balance is
accepted as a new owner result.

## V133 — Paper overlay A/B run isolation

The existing Paper Bot overlay now rechecks Charts Auth after its personal
ledger RPC before rendering a private run. Auth state changes immediately
clear private runs, selected receipt and owner ID; they invalidate any
in-flight load generation. Public observer output remains separate and
read-only. The authoritative server `auth.uid()` owner checks still apply
for control commands, and the code never bypasses RLS.

## V134 — Production candidate, not a production signoff

The charts-facing account, header Paper Bot, contextual Paper Dock, mobile
account navigation and personal workspace no longer rely on the developer-only
`VITE_CHARTS_REVIEW=true` switch. Public releases can set
`VITE_CHARTS_REVIEW=false`, `VITE_VETO_CHARTS_MEMBER_EXPERIENCE=true`.
Developer performance/mocked QA diagnostics remain behind the review flag.

The V134 candidate preflight is **opt-in** on isolated Render only:
`VETO_CHARTS_PRODUCTION_CANDIDATE=true`. In that mode the build requires
actual consumer Charts public credentials, NO synthetic QA, review mode OFF,
member UX ON, existing-user-only Auth, prospective Memory writes OFF, and
a strict `npm run audit:charts:gate` pass (no HIGH/CRITICAL npm advisories
and valid npm advisory service response). It fails closed otherwise.
The user-facing production URL and V109 original are unchanged.

The temporary existing-user-only guard is intentional: no new account emails
or production signups should be opened before real SMTP/OTP, redirect and
two-owner A/B privacy acceptance. Owner Memory is excluded until a secure,
dedicated Charts-only server credential and A/B validation are complete.
This is a release candidate, NOT proof of full product production readiness.

## V134 controlled public access (optional safe first phase)

A limited public rollout may set `VITE_VETO_CHARTS_EXISTING_USER_ONLY=true`
instead of the staging-only `VITE_VETO_CHARTS_EXISTING_USER_QA=true`.
Both force login mode and `shouldCreateUser=false`, but the public mode
renders an explicit **early access** banner, not a synthetic QA claim.
Public charts can remain accessible while full signup, SSR owner Memory
and unverified multi-account Paper workflows await the independent owner
A/B + OTP release gates. The server Paper access remains subject to
the existing `auth.uid()` checks. Never call this a complete paid launch.

## V134 Paper Bot alternate Auth entry guard

The Paper Bot overlay includes a second email entry. It now respects
the same login-only gate as the main account: both staging's
`VITE_VETO_CHARTS_EXISTING_USER_QA=true` and limited public access'
`VITE_VETO_CHARTS_EXISTING_USER_ONLY=true` force
`signInWithOtp(... options.shouldCreateUser=false)` in that dialog.
No alternative flow should silently create an account during the
controlled launch. Supabase project settings remain authoritative;
this is a client safety measure, not a project-wide signup shutdown.

## V134 unified Paper authentication in controlled rollout

The Paper Bot's separate magic-link dialog now displays a direct
`/login/` button if either `VITE_VETO_CHARTS_EXISTING_USER_ONLY=true`
or `VITE_VETO_CHARTS_EXISTING_USER_QA=true`. This routes visitors to the
same six-/eight-digit email OTP entry used by the account, avoiding
unverified Supabase magic-link redirects and a secondary signup bypass.
In the open-registration future mode the original magic-link UI stays
available only after separately verifying the allowed redirect origin.
