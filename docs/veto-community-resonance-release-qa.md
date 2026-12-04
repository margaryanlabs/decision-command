# VETO Community — Resonance research social module (12 November 2026)

## Status
This is the consumer VETO Charts Community code candidate on
`feat/veto-community-trust-safety-20261112`, stacked on draft PR #773 via draft PR #780.
**It is not merged to the final Charts Render production service.**

Static visual QA preview: https://veto-community-safety-qa.onrender.com/community/
Source PRs:
- https://github.com/margaryanlabs/decision-command/pull/773 (foundation)
- https://github.com/margaryanlabs/decision-command/pull/780 (Resonance / security / evidence / Replies)

### Delivered
- Bilingual RU/EN responsive social Research Feed and profiles.
- Fully readable user ideas; forward timestamped immutable original; conservative claims.
- Author follows, reactions, bookmarks, public idea links, comments and threaded replies.
- Publish from real VETO Charts SVG after observed/closed-candle safety gate,
  or attach locally supplied image. Store at most one WebP in an owner-scoped,
  private, immutable-after-linking Supabase Storage bucket. Never label it verified.
- Moderation queue, idea and comment reports, audit log, protected moderator roster;
  no user-editable metadata used as authority.
- Obsidian + Resonance: wine aurora hero, color-coded real research tags, filter
  bar, 3-step Idea Studio, responsive mobile research drills, animated hover
  edges with reduced-motion option.
- Six real capped research tags: structure, breakout, liquidity, risk,
  macro, validation. Once created, labels are immutable and copied into the
  private original snapshot. Backend validates maximum three allowed tags.
- Arena compares existing public long/short hypotheses by market and opens their
  actual comments (zero invented scores or votes). Rooms use actual published
  idea discussions and do not pretend to be realtime chat.
- Tag classifications are **editorial topic labels only**, not proof/quality
  or automatic market analysis.

### Consumer data migrations: ALREADY APPLIED
Consumer LABS2 Supabase Charts project: `zomtqhwbkzvgbaxfzxvs`.
Sources are ONLY under `supabase/charts-migrations/`, not institutional migrations:
1. `veto_charts_community_v1_rls_social`.
2. `veto_charts_community_trust_safety_v1`.
3. `veto_charts_community_threaded_replies_v1`.
4. `veto_charts_community_chart_snapshots_v1`.
5. `veto_charts_community_research_tags_v1`.

Do not reapply these migration files. Charts and Intelligence Supabase/Auth
MUST remain isolated. No private API or service-role key in browser code.

### QA evidence
- Render QA build command checks `npm run typecheck`,
  `npm run typecheck:charts`, `node --test` for Community/Trust & Safety,
  and `npm run build:charts-review`.
- RLS/schema inspections confirm public original is immutable; only signed-in
  members can insert their own research tags and tags cannot be updated.
- Performed a transaction-scoped impersonation test by setting an
  `authenticated` role and a synthetic alternate JWT UID:
  original tags were captured, own user bookmark was not visible to the
  other UID, reaction impersonation was denied.
  Test concluded with ROLLBACK and verified 0 test profiles/ideas/comments/bookmarks
  remained. **This is not a real two-account browser test.**
- Browser-extracted public static preview renders Community and its safe
  moderator-unavailable state without a crash. The visual QA app has no
  consumer Supabase Auth credentials; do not use it to claim live user
  feature verification.

### Operational blockers to fully public release
1. A real two-account Auth/RLS end-to-end test plus screenshot/chart storage
   upload and URL read in the deployed Charts app. The Charts project currently
   has only one real Auth account, and no public ideas yet.
2. Confirm a real trained moderator, account recovery and an abuse escalation
   protocol before unrestricted user-submitted posts.
3. Browser/phone QA across keyboard, screenreader, narrow display, iOS/Android,
   upload failures, and RU/EN behavior. Playwright test script is included but
   connected browser runners may not be available.
4. Coordinate and reconcile all concurrent Academy/Paper Bot/Eye Lite/Charts
   changes with the CENTRAL release manager. Do not change the main Render
   domain, service branch, SSR settings or production release.
5. Independent market proof/outcomes, Paper Proof, automated evidence scoring,
   realtime chat, notifications and public reputation statistics are **not
   implemented** and must not be claimed. Research Rooms are currently
   asynchronous, idea-linked threads by design.

### Product rule
Do not publish fabricated live trading profit, fake community popularity,
fake counts, implied execution, or synthetic market charts without clear
"example" labeling. Preserve the author's original idea and time.
