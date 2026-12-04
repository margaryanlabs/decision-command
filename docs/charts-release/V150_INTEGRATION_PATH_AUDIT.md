# V150 integration source-file collision audit

Base: release/veto-charts-v134-production-candidate-20261111
This is a GitHub compare audit, not a merge or green QA result.

## V147
- Head: release-candidate/veto-charts-integrated-v147-20261112
- Difference: ahead 161, behind 23, changed files 59

## Community
- Head: feat/veto-community-trust-safety-20261112
- Difference: ahead 144, behind 106, changed files 40

## Commerce
- Head: feat/veto-charts-live-commerce-integration-20261112
- Difference: ahead 81, behind 1, changed files 57

## Obsidian
- Head: feat/veto-charts-obsidian-glass-20261112
- Difference: ahead 17, behind 114, changed files 7

## V147 + Community (17 shared paths)
- .github/workflows/veto-community-qa.yml
- docs/veto-charts-community-v1-schema.sql
- docs/veto-charts-community.md
- review/charts/main.tsx
- scripts/prepare-charts-render-preview.mjs
- src/components/charts/use-veto-charts-community.ts
- src/components/charts/veto-charts-community.css
- src/components/charts/veto-charts-community.tsx
- src/components/charts/veto-charts-experience.tsx
- src/components/charts/veto-charts-v105-muted-red.css
- src/components/charts/veto-charts-v86-landing.css
- src/components/charts/veto-charts-v86-landing.tsx
- src/lib/veto-charts-community-data.ts
- src/routes/community.tsx
- supabase/charts-migrations/20261112093853_veto_charts_community_v1_rls_social.sql
- tests/veto-charts-community-browser.mjs
- tests/veto-charts-community-preview.test.mjs

## V147 + Commerce (34 shared paths)
- docs/VETO_CHARTS_COMMERCE_2026_11_12.md
- docs/sql/VETO_CHARTS_COMMERCE_SCHEMA_PREVIEW.sql
- package.json
- review/charts/main.tsx
- scripts/prepare-charts-render-preview.mjs
- src/components/charts/veto-auto-paper-live.tsx
- src/components/charts/veto-charts-access-journey.css
- src/components/charts/veto-charts-access-journey.tsx
- src/components/charts/veto-charts-account.tsx
- src/components/charts/veto-charts-commerce-milestone.css
- src/components/charts/veto-charts-founder-welcome.css
- src/components/charts/veto-charts-founder-welcome.tsx
- src/components/charts/veto-charts-membership.css
- src/components/charts/veto-charts-membership.tsx
- src/components/charts/veto-charts-profile-locale.css
- src/components/charts/veto-charts-v86-landing.tsx
- src/domain/veto-charts-commerce.ts
- src/domain/veto-charts-founder-email.ts
- src/domain/veto-charts-lifecycle.ts
- src/domain/veto-charts-oauth-guard.ts
- src/domain/veto-charts-paper-milestone.ts
- src/domain/veto-charts-payment-protocol.ts
- src/lib/nowpayments.server.ts
- src/lib/veto-charts-payments.server.ts
- src/routes/api.entitlements.ts
- src/routes/api.payments.now.ipn.ts
- src/routes/api.payments.now.status.ts
- src/routes/checkout.tsx
- src/routes/pricing.tsx
- tests/payment-identity-safety.test.mjs
- tests/veto-charts-commerce.test.mjs
- tests/veto-charts-commercial-ux.test.mjs
- tests/veto-charts-payment-protocol.test.mjs
- tests/veto-charts-payment-security.test.mjs

## V147 + Obsidian (7 shared paths)
- .github/workflows/charts-v141-obsidian-glass-qa.yml
- docs/charts-release/V141_OBSIDIAN_GLASS_VISUAL_LANGUAGE.md
- review/charts/index.html
- review/charts/main.tsx
- src/components/charts/veto-charts-obsidian-glass.css
- src/routes/__root.tsx
- tests/veto-charts-obsidian-glass.test.mjs

## Community + Commerce (3 shared paths)
- review/charts/main.tsx
- scripts/prepare-charts-render-preview.mjs
- src/components/charts/veto-charts-v86-landing.tsx

## Community + Obsidian (1 shared paths)
- review/charts/main.tsx

## Commerce + Obsidian (1 shared paths)
- review/charts/main.tsx

## Merge order / rollback safeguard
1. Freeze latest v134 SHA; newer Eye V6 and Academy V148 must not be overwritten by older V147.
2. Port Community trust/safety as authoritative Community version; do not reapply existing Charts migrations.
3. Port Commerce from live-first branch with explicit paymentsLive=false; hand merge original routes and static nav.
4. Port Obsidian only as scoped CSS, preserve candle and risk colors, disable mobile glass blur.
5. Resolve overlapping main.tsx, landing, preview scripts, package scripts, auth/payment routes by direct code review.
6. Run full QA on final SHA with real Render Labs isolated service and two genuine Charts users.
7. Release only with rollback and verification; no change to institutional Supabase/Memory, main DNS, live-money orders.
