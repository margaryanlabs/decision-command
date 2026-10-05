# VETO Supabase Auth email templates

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
