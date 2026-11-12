# VETO Community — isolated Charts feature preview

Status: **interactive UI preview; not a public social platform yet**.
Branch: `feat/veto-charts-community-ru-en-20261112`.
Base: `release/veto-charts-v134-production-candidate-20261111`.

## Scope

- URL: `/community`, independently routed by TanStack Start.
- Entry points: Charts public landing desktop navigation and terminal header.
- UI: research feed, illustrative chart previews, idea detail, argument/challenge pane,
  RU/EN Idea Studio, local-session comments/reactions/bookmarks, member/analyst profile
  previews, Discussions, Arena, Rooms.
- Brand: Carbon Black / quiet V105 crimson, isolated `vcom-` class namespace.
- Existing VETO Charts design, chart rendering and Paper Bot remain unchanged.
- Shared `useI18n()` provider controls RU/EN; landing toggle synchronizes it.

## Truth boundaries

The three baked-in cards are **visual examples only**, explicitly marked DEMO EXAMPLE.
They do not show live prices, real authors, outcomes, evidence validation or real
trading results. New ideas are added **only to component memory** and disappear
on refresh. Local comments, likes, bookmarks and Arena selections are equally
ephemeral. No networking, writes, user tracking, stored secrets or authentication
schema changes occur in Community.

## Release prerequisites (do not silently skip)

1. Confirm the Community route serves on the target Charts Render host, including
   a deep link and refresh to `/community`; static-only review builds may have
   different routing configuration.
2. Implement consumer-**Charts** Supabase storage after a separate migration review:
   profiles, ideas, immutable versions, comments, follows, bookmarks, reports and
   moderation. Do not use institutional Decision Command auth or datasets.
3. Enforce tenant/owner RLS, moderation, rate limits, anti-spam and human-friendly
   reporting before enabling public create or reply.
4. Add a server-side immutable original idea snapshot, trusted source/time identity,
   data-feed provenance, and revision history before claiming verification.
5. Integrate Paper results via the existing governed Charts evidence ledger only,
   never by trusting client-supplied profitability.
6. Replace examples with real empty states and actual user-generated data, or keep
   examples visibly labeled as examples in any QA deployment.
7. Test RU/EN, desktop/mobile, keyboard navigation, screen readers, focus in dialogs,
   signed-out behavior, Render environment parity and CSP before release.
8. Have the release coordinator merge this isolated PR with AI Lite/Academy/Paper
   branches only after separate integration review and passing CI.

## Developer smoke steps

```sh
node scripts/generate-route-tree.mjs
npm run typecheck
npm run typecheck:charts
node --test tests/veto-charts-community-preview.test.mjs
```

This branch does **not** deploy or change the production database.
