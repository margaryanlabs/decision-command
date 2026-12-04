# VETO Charts / Intelligence — V206 Master Audit (16 November 2026)

**Verdict: NO-GO for commercial/real-money production; preview FIRST.** This is an evidence audit, not a claim that an authored feature passed a full integration test. This audit left Render production, domains, Supabase data/schema, paid billing, exchange keys, trading permissions and HELIX worker unchanged.

## Version control and live evidence

- **GitHub:** `margaryanlabs/decision-command`.
- **Live Render Labs:** `veto-charts-live` (`srv-dbqctpl6e07s73eri20g`) last successful deploy `dep-dbsnciu7bikc73bv5b6g` from `ae8af9f2b96d5c1312aa348df656500392744882` **V190**.
- **Failed V191 deploy:** `dep-dbsnm03ncjis73febo00`, source `103ce4a6bdece0965a3902d1006a4606f95341cd`; Render `pipeline_minutes_exhausted` — application compilation never started.
- **Existing live QA:** `veto-charts-v183-unified-qa.onrender.com`, deploy `dep-dbsnkc67bikc73bvjpo0` from `8a2b6cb5b689013b6e6fafe3c1849a30768e28b6`. **It is V191-era, NOT V206.**
- **Exchange QA:** `veto-charts-v196-exchange-qa-isolated` initial build blocked by the same Render minutes quota.
- **V202:** Draft [#840](https://github.com/margaryanlabs/decision-command/pull/840) `0bfee9e88b8fae904a48a762ad416f85a493b77a` combines V201 UX + HELIX Private V22 + Exchange TESTNET safety.
- **V206:** Draft [#844](https://github.com/margaryanlabs/decision-command/pull/844) `integration/veto-charts-v206-allstreams-preview-20261116`, current initial integration `cc870522...`, workflow trigger patch `42d1154f21a6a9ed604c310fb91a4c0de59c9894`. Adds V203 Lens tap fix, V204 compiled React browser QA, V205 fail-closed test-network/lineage gate while preserving V202 HELIX, spot and auth QA scripts.
- **Lineage:** LIVE V190 → V206 GitHub comparison `ahead 549 / behind 0` as of `42d1154f...`. Ancestry alone is not a deploy certificate.
- **CI:** GitHub Actions `startup_failure`, zero jobs executed. No complete exact-V206 build or visual acceptance result.

## Traceability matrix

| Yesterday's work / decision | Implemented in source | Evidence missing before release |
|---|---|---|
| True-black, ivory and dark VETO oxblood; avoid violet | V189–V201 + HELIX UI integrated into V206 | No actual V206 React browser screenshots or Android QA |
| Mobile chart command bar, modes, Lens, HUD, Time Machine | V194–V201 plus V203 pointer fix in V206 | V203 isolated Chromium 6/6 is **not** V206 full product test; actual V204 E2E unrun |
| Real-source MID vs CLOSED candle, WAIT/risk explanations | V195/V196+ code in V206 | Signed quote provenance, freshness, feed failure and real user experience E2E |
| Paper Bot, research, Evidence and Decision memory | Existing code preserved | New exact-SHA worker/owner A-B isolation/restart and forward integrity |
| HELIX Private bot catalog + risk setting | Draft #830 V1–V22 integrated | Actual worker, funded ledger and private-user permissions not production-deployed/certified |
| Binance/Bybit/OKX Exchange Command | Draft #829 plus V202 safety source | Real signed TESTNET order lifecycle, unknown ACK/recovery, concurrent DB locks |
| Real orders with real capital | **LIVE OFF** by source gate | No real-money release authority or independent risk certification |
| Secure key rotation + one-inflight reservation | V201/V202 SQL **review-only** | No permanent V202 RPC install, two-session QA, fail-closed permissions proof |
| Sign-up/OTP/session & private charts account | Frontend/backend source present | Two real users OTP/session restore, owner-specific RLS |
| NOWPayments/subscriptions/refunds | Foundational code present | Real merchant sandbox E2E, IPN, revoke, idempotency |
| Charts production deployment | Live V190 only | New render build and user visual approval |
| Intelligence institutional engine | Separate service/product | Supabase Intelligence `PAUSING`; production worker not verified |

## Actual Supabase evidence (READ ONLY)
- Charts LABS2 `zomtqhwbkzvgbaxfzxvs`: **ACTIVE_HEALTHY**, **33 migrations**, confirmed V193/V194/V195/V196/V197/V199 exchange foundation. SQL catalog shows legacy `vc_live_reserve_spot_order` and `vc_live_apply_order_observation` but not required versioned `vc_live_reserve_spot_order_v202`.
- Separate Charts/HELIX QA `gwkuwnjwlquolcnwlxug`: **ACTIVE_HEALTHY**, **23 migrations**, HELIX prospective QA owner/RLS/funding/risk through V14; not evidence of live HELIX worker.
- Advisor on Charts: **22** RLS-without-policy notices (many may be intentional service-only), **3** anonymous and **10** authenticated `SECURITY DEFINER` callable-function warnings, plus leaked-password-protection warning. Review each ACL and owner check rather than indiscriminately changing policies.
- Institutional Intelligence `iabqsmenoiksrnyoxabz`: **PAUSING** in **separate account/org**; no cross-project data movement performed.

## Current gates

1. **Render Build Pipeline:** restore LABS workspace build minutes; upgrading a runtime to $7 does not necessarily restore build minutes. Avoid repeated build triggers until quota/billing is resolved.
2. **CI:** GitHub Actions startup failures are infrastructure failures, not test PASS. A written workflow doesn't certify a release.
3. **Exact V206 SHA:** `npm ci --no-audit --no-fund`; `npm run qa:charts-v202-unified`; `npm run qa:charts-v204-staging`; `npm run qa:charts:production`; plus lineage `VETO_LIVE_BASELINE_SHA=<actual Render live SHA> npm run qa:charts-release-lineage` (using current successful deploy). Capture build logs/QA screenshots at 320/390/430/700/701/1440px.
4. **QA service not production:** deploy V206 in a separate Render LABS QA environment with Charts QA database and LIVE/payment/worker gates disabled. Do not switch `vetointelligence.com`.
5. **Security and execution:** genuine two-user Auth/RLS, 3-venue signed TESTNET and market data failure recovery, V202 DB owner-concurrent locks, no unknown order resubmission, no misleading PnL, stop/circuit-breaker, HELIX paper/funding audit.
6. **User review:** allow hands-on Charts, Bot Collection, Paper, Exchange read-only, chart UX on desktop/Android; record defects and fixes.
7. **Production only after explicit GO:** record exact SHA/rollback, then first approve public **research/paper preview**. Real funds, paid HELIX and payment activation require independent separate gates.

**Do not claim profitable live automated trading, V206 fully deployed, or a passed full build based on source-only test counts.** Public 16 November messaging may label development as **limited product preview** if explicitly qualified.
