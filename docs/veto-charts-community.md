# VETO Community — Charts consumer social network

## Implementation state (12 November 2026)

- Branch: `feat/veto-charts-community-ru-en-20261112`
- Draft PR: https://github.com/margaryanlabs/decision-command/pull/773
- Route: `/community` on the existing Charts host **after the release manager merges and deploys it**.
- Languages: Russian and English, using the shared `useI18n()` provider and persisted `veto-locale`.
- Brand: quiet crimson, carbon black, namespaced `vcom-` CSS.
- No standalone site, no separate Auth, no Intelligence database access.

## Database (DONE, additive)

The active consumer Charts Supabase project is `zomtqhwbkzvgbaxfzxvs` (LABS2 connection).
An isolated additive migration was successfully applied there:

`20261112093853_veto_charts_community_v1_rls_social`

Its exact source is stored only in:
`supabase/charts-migrations/20261112093853_veto_charts_community_v1_rls_social.sql`

**Do not place this migration in the institutional `supabase/migrations` directory, re-apply it, or change the original Intelligence database.**

The eight new `public.vc_community_*` tables are: profiles, ideas, idea_originals, comments, follows, bookmarks, reactions, reports. Every table has RLS. Server-side timestamps, owner insert policies and column-level grants prevent client-side forgery of author, status, or time. Original captures are written by a private-schema trigger, and clients can only read them. Server rate gates limit ideas and comments. Pre-release checks confirmed the policies and restricted column grants.

Pre-existing Charts security advisor warnings for unrelated Paper/Telegram functions were not modified.

## Frontend behavior

- Public visitors can read up to 30 published ideas and their comments.
- Existing Charts Auth users can initialize a public Community profile, create ideas, comment, follow authors, bookmark, like and report ideas. All writes use the **consumer** Supabase publishable client; no service-role or private keys in browser code.
- Every idea requires a title, rationale, and explicit invalidation. The original snapshot is immutable. Client cannot edit/delete published ideas.
- The social feed shows real member ideas when present. With no real ideas it may display explicitly labeled example cards. **Never mistake illustrations for market data or verified trading performance.**
- Live market-chart snapshots, technical-claim verification, evidence scoring, real Paper Bot linking, automatic moderation and notification delivery are **not yet implemented**.
- Arena and Rooms remain clearly marked UI concepts, not live conversations.

## Must pass before production

1. Run `node scripts/generate-route-tree.mjs`, `npm run typecheck`, `npm run typecheck:charts`, and `node --test tests/veto-charts-community-preview.test.mjs`.
2. Validate real Auth with two consenting test accounts using the **Charts** Supabase project only. One user must not mutate another user's posts/bookmarks. Anonymous reads must not reveal private reactions, bookmarks or reports.
3. Verify server rate limits, original snapshot capture, hidden-post policies, report workflow and admin moderation path. This release does not currently include moderator approval/hide UI: prepare operational review before opening public submissions at scale.
4. Browser QA on phone and desktop, RU/EN switching and persistence, keyboard tab order, modal focus trap, reduced-motion, live/empty/error/loading states.
5. Ensure the active Render Charts service is on the intended branch, correct runtime env, proper route handling for `/community`, and the expected CI gates pass. Do not change the service's branch for this PR alone.
6. Central release coordinator must reconcile current parallel Paper Bot / Eye Lite / Academy work before merging. Never auto-deploy this branch by assuming it is the active production source.

## Smoke checks

```sh
node scripts/generate-route-tree.mjs
npm run typecheck
npm run typecheck:charts
node --test tests/veto-charts-community-preview.test.mjs
```
