# VETO Charts — i18n acceptance matrix (Draft PR #908)

## Product rules
- English (`en`) is the **first-visit default**, regardless of browser/OS locale.
- An explicit `?lang=<supported>` deep link wins and is persisted for subsequent navigation. A previously chosen locale is restored for URL visits without `lang`.
- The compact selector uses flag + ISO code; the expanded/native select uses flag + native language name. All locales: `en, ru, es, de, fr, pt, tr, ar, zh, ja, ko, uk, hi, id, it, vi`.
- English-only fallback is permitted for content that has **not yet been translated**. It must never be presented as a fully translated product. Source documents, user messages, symbols, prices and evidence must not be silently machine-translated.
- Armenian `hy` Academy-specific reading mode is not a general product language.
- Existing `vc_profiles` locale persistence is only `en/ru`: additional locale preferences stay in browser storage pending a separately reviewed DB change.
- Public SEO indexable translations are EN/RU. Other locales retain `noindex, follow` until full content and metadata are reviewed.

## Scope / actual code coverage
| Surface | Covered in PR #908 | Still requires QA/completion |
| --- | --- | --- |
| Global nav, footer and picker | 16 native labels, flags, language-safe links, RTL | Check real browsers at 320–1440px and Fold |
| Landing hero and pricing | 16 languages for hero, detailed product blocks, pricing and memberships | Read every translated string for meaning and text overflow |
| Product storytelling | 16-language main titles/CTAs in Workflow, HELIX, Decision, Risk, Paper and Eye; 16-language HELIX kinetic intro/status | Secondary scene steps and chart labels remain EN/RU fallback |
| Eye Lite | 16-language shell, major tabs, map guidance and trader-priority board (headings, source cautions, market metric labels) | Nested live market scanner, source status/reasons and global context components still use EN/RU fallback |
| Community | 16-language first fold, sidebar/tabs, discovery/preview/safety text | Deep discussions/studio/modals only EN/RU fallback; user content stays source-native |
| Charts Terminal | 16-language navigation, shortcuts, replay, all 9 drawing kinds/actions/layers and Decision Surface conditions/risk labels | Nested Risk Lens, deeper inspector/source panels and some chart analysis remain EN/RU fallback |
| Account / login | 16-language nav (12 sections), first fold, email/Google/Apple/OTP prompts, 9 auth-error categories and complete browser-local Watch Center | Member tabs, profile internals and payment details still partly EN/RU fallback; en/ru server profile only |
| SEO / URL state | 16 accepted `?lang`, preference persistence, EN default, Arabic RTL with LTR chart, and matching English-first static QA routing/metadata | Browser transitions, hydration and canonical metadata require live browser validation |

## Acceptance scenarios (not executed by this document)
1. Fresh storage: `/` and `/veto-charts` display English even with an RU browser.
2. Select each locale; header, footer and supported screen sections switch immediately and remain accessible with keyboard and touch.
3. Enter `?lang=de` directly; navigate to community, chart, terminal, account, back; DE preference remains. Select EN; remove explicit language query.
4. Verify EN/RU account locale still syncs to the existing profile. Other locales must never write invalid values to `vc_profiles.locale`.
5. Verify OTP, Google and Apple sign-in routes with language switches. Test error messages without exposing credentials.
6. For `ar`: document direction RTL, but numerical OHLC axes, live market values and chart gestures preserve LTR semantics.
7. Verify typography and no clipped controls at widths 320, 360, 375, 390, 430, 600, 700, 820, 1024 and 1440; especially Galaxy Z Fold 5 collapsed and unfolded.
8. Test Light/Dark, accessible native select focus and screen reader language labels.
9. Run `npm run typecheck`, `npm run test:charts-languages`, `npm run typecheck:charts` and the Charts QA suite from a clean checkout. Structural source assertions alone do **not** authorize merge.
10. Compare PR against active Render LABS production branch and parallel PRs before controlled integration. Do not deploy without passed build and browser acceptance.

## Release gate
Production Render LABS `veto-charts-live` was observed (read-only on 23 Nov 2026) at commit `e2102e08c13e1edfd2e47764da3fbf6cd775f7b8` on `release/veto-charts-v134-production-candidate-20261111`. The language PR targets this branch. PR #907 is a separate parallel decision-cockpit track. No production or real-order/billing changes are in scope here.

**Current state: DRAFT / NOT VERIFIED FOR PRODUCTION.**

**Isolated Render LABS QA verification on 23 Nov 2026:**
- Service `veto-charts-i18n-qa-20261123` (`srv-dc1n7p59fdbs73bakpgg`), URL: `https://veto-charts-i18n-qa-20261123.onrender.com/`.
- Deploy `dep-dc1n8nhksfps739ccek0`, code SHA `f1b725d840aa1c3ea2355dcfcc07aff6969c2136`, state **live**.
- Real Node language contract tests: **30 passed / 0 failed**.
- `npm run typecheck:charts`: **passed**.
- `npm run build:charts-review` (Vite client build and preview preparation): **passed**.
- Browser interaction/screenshot testing is **not verified**. The automated browser did not start because its provider wallet was out of credit. Do not represent this as browser PASS.
- Full-root `npm run typecheck`, wider integration/regression suite, account auth acceptance, RTL visual check, mobile screenshots and independent translation review are still outstanding.
- GitHub Actions have `startup_failure` before jobs; the separate Vercel status reports a build-rate-limit failure. Neither changes the successful Render QA result.
- Documentation-only commits after this QA must not be confused with the exact tested code SHA. Revalidate the final release candidate at exact SHA before merge/deploy.
