# VETO Supabase Auth email templates

## VETO Charts production

Use project `veto-charts` (`zomtqhwbkzvgbaxfzxvs`) and the storefront `https://vetointelligence.com`.
In **Authentication → Emails → Templates**, use `supabase/templates/charts-access.html` in both slots.

| Template | Subject |
| --- | --- |
| Confirm sign up | `Confirm your VETO Charts access` |
| Magic Link | `Your VETO Charts sign-in code` |

Keep both `{{ .ConfirmationURL }}` and `{{ .Token }}`. Verify a new signup and a returning sign-in after saving the hosted templates. The Charts storefront supplies an allowlisted post-auth path on `vetointelligence.com`. SMTP controls delivery, while the Charts project's Auth templates control the message.

## Decision Command production

Production project: `veto-decision-command-production`

Canonical app URL: `https://veto-decision-command.vercel.app`

## Hosted Supabase settings

For hosted Supabase, templates are applied in **Authentication → Email Templates**.

- Confirm signup subject: `Confirm your VETO access`
- Confirm signup HTML: `supabase/templates/confirmation.html`
- Reset password subject: `Reset your VETO password`
- Reset password HTML: `supabase/templates/recovery.html`

Keep `{{ .ConfirmationURL }}` intact. The application passes the canonical VETO redirect explicitly for signup, resend, and recovery.

## URL configuration

Set Site URL to:
`https://veto-decision-command.vercel.app`

Allow redirect URLs:
- `https://veto-decision-command.vercel.app/auth`
- `https://veto-decision-command.vercel.app/auth?intent=confirm`
- `https://veto-decision-command.vercel.app/auth?intent=recovery`

Localhost should be used only for development, never as the production Site URL.

## Sender identity

The default Supabase mailer can still show a Supabase-owned sender domain. For a true `VETO <auth@your-domain>` From identity, configure a verified custom SMTP provider in Supabase Auth.


## Production verification and rollout (2026-10-12)

**Observed problem:** actual messages received on 2026-09-23 and 2026-10-05
from `Supabase Auth <noreply@mail.app.supabase.io>` had the generic subject
`Confirm your email address` and contained
`redirect_to=http://localhost:3000`. They were issued by project
`iabqsmenoiksrnyoxabz`. This proves the old branded templates were not
active for those emails and that a redirect to localhost existed. The PR
frontend fix does not by itself change hosted Supabase Auth settings.

**Required hosted changes** (project `iabqsmenoiksrnyoxabz`):

1. Supabase Dashboard → Authentication → URL Configuration:
   - Site URL: `https://veto-decision-command.vercel.app`.
   - Redirect URLs: `https://veto-decision-command.vercel.app/auth`,
     `https://veto-decision-command.vercel.app/auth?intent=confirm`,
     `https://veto-decision-command.vercel.app/auth?intent=recovery`.
   - Never use localhost for the hosted production Site URL. Localhost may
     remain as an explicitly scoped *development* allow-list entry.
2. Authentication → Email Templates:
   - Confirmation subject: `Confirm your VETO access`.
   - Paste the FULL HTML from `supabase/templates/confirmation.html`.
   - Recovery subject: `Reset your VETO password`.
   - Paste the FULL HTML from `supabase/templates/recovery.html`.
   - Preserve `{{ .ConfirmationURL }}` without escaping/modifying the token.
3. Authentication → SMTP:
   - For branded `VETO <auth@verified-domain>`, configure a verified SMTP
     provider and authenticate SPF/DKIM/DMARC for the sending domain.
   - Without SMTP, the sender may stay `Supabase Auth` and default
     sending limits may apply even after HTML templates are installed.
4. Test using an **owner-controlled new test address** (or a disposable
   plus-alias that reaches the user's real mailbox), and record outcomes:
   - signup accepted / exactly one confirmation email received;
   - subject, sender, brand and exact `redirect_to` **host and path**;
   - click once → `/onboarding` and authenticated session;
   - sign out → password login → private workspace;
   - wrong password → safe error; resend confirmation → no localhost;
   - forgotten password → email → reset screen → new password → login;
   - expired/reused link → actionable retry, no infinite loader.
   - Never paste actual OTPs, tokens, reset URLs or passwords into PRs/logs.

**No live end-to-end confirmation should be claimed** until all above
steps are completed. Changes to Vercel/frontend code alone cannot install
the hosted Supabase auth templates or update its Site URL.
