# PR #761: release recovery and independent research review

2026-11-11 UTC. Branch `feat/charts-strategy-registry-20261111`.
Implementation SHA: `4df92072cb315dbe2e9d76cde9be1503b7d67507`.
Final QA candidate: `48162c83f2d8452f032ba66e844bd249789542e6`.
Release base: `33d25f52fcad813111238ba4037f51b54c0e31cd`.

This continues [the original architecture audit](STRATEGY_REGISTRY_20261111.md).
The original audit/evidence files are retained as historical observations, not
rewritten to imply that these changes were already deployed at that time.

## Before this stage

PR #761 was Draft at `4354e9a2`. Registry 1.0 inventoried nine PR #754
strategies, with one Long/Flat Donchian adapter, V113 historical research,
V118 comparisons and a blocked Forward Paper plan. Eight models were
SOURCE_ONLY. The first BTC/ETH datasets contained 480 usable closed bars each.
Local narrow QA passed; the broad legacy release suite stopped at the landing
route. GitHub Actions had `startup_failure`; Vercel Chromium lacked `libnspr4.so`.
Production Render served `33d25f52`. V124 remained a separate Draft PR.

## Changes and why

`cd35350a9921c0b8bdaf41787a1aa05207f4939a` froze the expanded research
protocol **before** acquiring/evaluating the new data. This is a Git record,
not an independently attested scientific preregistration.

`e61bde94f14fc1fd899861b6333a1aeb440bcaa4` repairs the real acceptance
journey: `/` is the landing; `/veto-charts/` is the terminal. V11 now clicks
the landing's actual terminal link and inspects V79's observed SVG candle
subpaths, rather than looking for obsolete individual `rect` elements.
V61/V62 use the same physical hit-testing helper. Other terminal-only tests
enter the actual terminal route. Current Smart/scenario/market/timeframe and
Account controls replace obsolete selectors; substantive assertions remain.

These tests exposed four product defects, repaired in existing components:

- Mobile chart top exceeded the existing 350px budget. Returning 6px of
  source-strip bottom padding keeps every control and restores the first fold.
- Intrinsic grid width clipped V69/V72 cards. A bounded single grid column
  keeps evidence within the available width.
- V71's missing-L2 reason was hidden until a book existed. The reason now
  renders when no book can be verified.
- After typing in Ask, the fullscreen button lost its click when input blur
  moved the mobile sheet. Reuse the existing Send-button pointer/focus guard;
  the real fullscreen assertion now verifies the full 900px viewport.

The full release workflow now includes `release/veto-charts-*` targets and the
shared helper path. Its existing Ubuntu 24.04 runtime installs Chromium **and
Linux libraries** via `playwright install --with-deps chromium`. A public,
invalid UI-only identity fixture is explicit; no real account token is used.
Workflow permissions remain `contents:read`; failures remain blocking.

`48162c83f2d8452f032ba66e844bd249789542e6` subsequently makes the
institutional test select the specific Scenarios option instead of racing an
asynchronous search cursor with Enter. It changes only the test. All seven
widths had passed independently; the repeated full gate exposed the timing race.

`4df92072cb315dbe2e9d76cde9be1503b7d67507` strengthens research evidence:

- Passport **1.1** requires actual input candles/funding, recomputes the
  dataset hash, and reruns the existing V113 engine before exposing results.
  Plausible hashes, fabricated metrics, foreign histories and changed funding
  fail closed. Async UI publication remains protected by the existing epoch.
- This proves local reproducibility, **not authenticated venue provenance**.
  A hostile browser can replace its whole projection; no client evidence is
  server admission. All promotion paths still return `allowed:false`.
- V113 engine **1.1** adds separately versioned, bounded research variants and
  includes final fold liquidation fees/funding in reported drawdown. Default
  signals, sizing, intrafold halt policy and public Paper runs remain unchanged.
- Original Passport 1.0 evidence is retained. New receipts have separate files.
- Expanded research reuses V113. No parallel execution engine was introduced.

No changed implementation file overlaps the currently inspected #760 diff.
No Auth/SSR/Memory policy, database schema, secret, worker, bot balance or
production domain was changed.

## Expanded Donchian experiment

[Protocol](research/DONCHIAN_REVIEW_PROTOCOL_20261111.json),
[all results](evidence/donchian-expanded-review-20261111.json),
[original-window Passport 1.1 results](evidence/strategy-registry-reviewed-20261111.json),
[source parity](evidence/donchian-source-parity-20261111.json).

Public Hyperliquid retrospective history: BTC and ETH, 3,360 consecutive closed
hourly bars each, June 1 through October 18. Raw requests, receive times and
normalized response hashes are committed. Missing/corrupt bars block the run;
there is no synthetic fill or source repair. The fixed window precedes the
original October/November sample.

There are 10 warmup days, 60 train days, 30 validation days and 40 chronological
holdout days. Fixed candidate, no refitting or winner filter. Thirteen 240h
evaluation blocks per asset reuse V113's three independent folds, each with
$1,000 reset equity. Therefore **the dollar sums below are not continuous
account returns**, and this is not a deployable account equity curve.

Nine fixed channel/ADX variants × two assets × three cost scenarios = 54
configurations, all retained. Fee/slippage/funding stress scenarios remain the
existing base/stress/extreme presets. Funding is assumed, not venue settlement.

Nominal 20/23 Donchian, net dollars summed across reset folds:

| Asset / costs | Train | Validation | Chronological holdout | Holdout closes |
| --- | ---: | ---: | ---: | ---: |
| BTC base | -35.15 | +5.54 | -2.62 | 5 |
| BTC stress | -53.89 | -5.02 | -10.14 | 5 |
| BTC extreme | -83.35 | -21.44 | -21.83 | 5 |
| ETH base | -38.80 | +3.93 | +13.98 | 6 |
| ETH stress | -67.72 | -6.75 | +6.43 | 6 |
| ETH extreme | -95.21 | -53.99 | -5.49 | 6 |

All 54 train configurations lose money; 38 validation and 36 holdout
configurations lose money. Nominal base train+validation+holdout sums are
BTC -$32.23 and ETH -$20.89. No configuration has more than six holdout closes.

Comparison uses the existing 45%-allocation, risk-capped Buy & Hold control
and zero exposure. It is not an uncapped spot buy-and-hold account. Under base
costs nominal holdout mean-fold delta versus that control is BTC -0.015pp,
ETH +0.389pp. Higher relative returns under costly scenarios can arise because
the control also deteriorates; they do not establish positive absolute returns.

Deterministic 5,000-resample 240h-block bootstrap ranges are exploratory:
nominal base holdout mean fold return BTC **[-0.191%, +0.096%]**,
ETH **[-0.133%, +0.459%]**. Both span zero. Four holdout blocks are too few
for reliable uncertainty calibration; independence is unverified. Holdout
one-sided block sign tests adjusted over the declared 54 comparisons all have
Bonferroni p=1. Train/validation tests are diagnostics, not candidate selection.
This does not establish the sign-symmetry/independence assumptions.

Nominal base maximum fold close/final-settlement drawdown: BTC 1.404%,
ETH 1.075%. Conservative full-held-bar OHLC envelopes: 2.020% and 2.410%.
The envelope assumes a high-before-low ordering and includes whole exit bars,
so it can overstate exposure after a stop. Neither measure recovers a true
intrabar path, a continuous strategy lifetime drawdown, funding/oracle payments,
order queue, gaps beyond the captured model, or actual venue execution.

Existing causal filter reason counts are preserved. They are not an independent
market regime classifier or a demonstration of robustness across all regimes.
The final holdout is temporally separate but **not independently OOS validated**:
the strategy was already known, prior candidate-search count is unknown, the
provider can revise historical data and no point-in-time archive is available.

The default adapter matches PR #754's immutable source
`4504646bd10580cea21e713785981007f76d937a` on **7,680 closed prefixes**,
zero Long-signal divergences. This does not compare Shorts, exits or sizing.

Every configuration remains `HISTORICAL_TEST`; Forward Paper and qualification
remain **BLOCKED**. No P&L is credited to any server ledger.

Reproduce from committed data without network:

```sh
node --experimental-strip-types tests/veto-charts-strategy-registry.test.mjs
node --experimental-strip-types tests/veto-charts-strategy-evidence-integrity.test.mjs
node --experimental-strip-types tests/veto-charts-strategy-expanded.test.mjs
node --experimental-strip-types scripts/veto-strategy-research.mjs
node --experimental-strip-types scripts/veto-strategy-expanded-research.mjs --evaluate
```

For source parity retrieve `src/lib/paper/strategies.ts` at the pinned upstream
commit, then pass its local path to `scripts/veto-strategy-upstream-parity.mjs`.
The script verifies the exact SHA-256 before importing it; it is an offline QA
reference, not bundled trading code. `--capture` refuses overwriting data and
the expanded evaluator refuses a changed frozen protocol hash.

## Hosted release blockers and owner action

The inspected run [42989539317](https://github.com/margaryanlabs/decision-command/actions/runs/42989539317)
has `startup_failure`, path `BuildFailed`, no jobs and zero check runs.
The associated workflow API record is a deleted, empty-name `BuildFailed`
placeholder. No test process started and no successful CI status was written.
After publishing `4df92072`, runs
[42999387229](https://github.com/margaryanlabs/decision-command/actions/runs/42999387229)
and [42999376942](https://github.com/margaryanlabs/decision-command/actions/runs/42999376942)
repeat `startup_failure`; the jobs endpoint returns `total_count:0`.
Official actionlint 1.7.12 (verified release checksum) accepts the workflow YAML;
Ubuntu runner labels and read-only permissions are valid locally.

The authenticated integration cannot inspect the decisive settings:
Actions general/workflow permissions, runners, billing usage and branch
protection endpoints return **403**. Rulesets returns **403**, with GitHub's
message to upgrade to Pro or make this private repository public. This does
not establish that billing is the startup failure's root cause.
The release branch API reports `protected:false`; required-check configuration
cannot be certified through the restricted settings endpoints.

The repository owner should:

1. Open the failed run's UI and read its startup annotations. Record the exact
   account/control-plane reason, because no runner logs exist.
2. Inspect [Settings → Actions → General](https://github.com/margaryanlabs/decision-command/settings/actions)
   for enabled Actions and allowed actions/reusable-workflow restrictions;
   confirm the pinned official checkout/setup-node/upload-artifact actions.
3. Check account [Billing and usage](https://github.com/settings/billing/usage)
   for Actions entitlement, spending limit/budget, payment and hosted-runner
   availability. Inspect runner settings for `ubuntu-24.04` support.
4. Inspect release-branch protection/required checks in repository Settings.
   If this private account lacks the needed plan, resolve that account
   capability deliberately; do not make the repository public as a workaround.
5. Rerun the actual Strategy Registry and Isolated Release QA workflows on
   the current implementation/PR revision. Require real jobs, executed tests,
   uploaded artifacts and successful check conclusions before merge.

Vercel deploy `dpl_AegQbbbvkmeQ8xDKhjQKwa7KYNjv` failed the Chromium gate
with `CHROMIUM_SYSTEM_LIBRARY_MISSING` / `libnspr4.so` after the static build.
That preview is not certified. The existing Linux QA runtime and Render build
are the reproducible alternatives; the mandatory browser gate was not removed
or converted to a non-blocking check.
The new automatic Vercel deployment of `4df92072`,
`dpl_A3cnqHb99NdVWdehq3kRd3TmawYW`, also has state **ERROR** with the same
missing-library reason verified in its build events. No successful Vercel
preview is claimed for this implementation.

## Security and running Paper: read-only observations

Charts Supabase was `ACTIVE_HEALTHY`; institutional Supabase remained `PAUSING`.
The institutional project is not a working dependency of this Charts slice.

Security Advisor, 09:40Z: 2 anon-executable SECURITY DEFINER RPCs, 7
authenticated-executable RPCs, 13 RLS-enabled tables without policies, and
leaked-password protection disabled. Definitions were inspected read-only:
public RPCs filter `public_observer`; private read/control/evidence/audit
projections check `auth.uid()` and owner/public scope; reviewed definers use an
empty search path. These checks do not certify all object authorization paths.
Live two-account API testing remains **BLOCKED** without two genuine QA tokens.
No permissive RLS policy or auth-setting change was made to clear an advisor.

Advisor references: [public definers](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable),
[authenticated definers](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable),
[RLS without policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy),
[password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
The strict dependency audit reports zero runtime advisories and seven
development advisories, none HIGH/CRITICAL; no dependency/lockfile change.

Public Paper snapshot at 09:43:29Z, last observations about 09:43:01Z:

| Strategy | Initial | Marked equity | Change | Ticks / fills |
| --- | ---: | ---: | ---: | ---: |
| BASELINE_DCA | $1,000 | $987.0210 | -1.298% | 4,060 / 35 |
| MOMENTUM | $1,000 | $952.1071 | -4.789% | 4,074 / 192 |
| VETO_GUARDED | $1,000 | $968.4145 | -3.159% | 3,962 / 172 |

These 12,096 ticks and 399 modeled fills are the unchanged running system,
not results of this patch. There were no restarts, resets or ledger edits.
No real-user, revenue, retention or strategy-edge improvement is claimed.

## Next user scenario

[Decision Card + Challenge + Risk Budget specification](DECISION_CARD_RISK_BUDGET_SPEC_20261111.md)
is **PLANNED**, with existing functions mapped, missing evidence explicit,
refusal/rounding/cost rules and concrete browser acceptance. The card and form
are not implemented in this release-recovery commit. Stabilize hosted gates
and owner isolation first; do not expand the feature surface to mask blockers.

Final command/deployment receipts and exact statuses are recorded separately
in [the QA receipt](evidence/release-recovery-qa-20261111.json), including the
complete list of changed files in this stage.

## Final verification and release state

| Area | Status | Verified result |
| --- | --- | --- |
| Full production QA command | TESTED | Exit 0 on `48162c83`; full TS, Charts TS, security, native suites, build/bundle gate, 29 browser scripts / 66 PASS observations |
| Registry / evidence / expanded research unit cases | TESTED | 7 + 5 + 4 passed, including malformed/conflicting provenance, funding, forged metrics/states, unclosed/future data and final cost drawdown |
| Existing research regressions | TESTED | V112, V113/V118 Proof Desk, V114 funding, V115 evidence, V118 checkpoints |
| Existing Memory / Intelligence bridge regressions | TESTED | Existing unit suites passed; no Memory implementation/migration change |
| Strategy Registry browser | TESTED | Local and remote 360/390/540/768/1440; recorded BTC loss and ETH gain, blocked promotion, no overflow/runtime errors |
| GitHub Actions | BLOCKED | `startup_failure` still occurs before jobs; final QA SHA runs 43000289307 / 43000283525 / 43000280727 |
| Existing Render Static QA | STAGING | `dep-dbq3qt8ae00c73d82dh0` LIVE at `48162c83`, finished 10:06:30Z |
| Production Charts | PRODUCTION | Unchanged `33d25f52`; no changes from this stage published to production |
| V124 SSR QA / #760 | STAGING | Unchanged LIVE `f418c507`; PR remains Draft at `e01d199d` |
| Vercel QA | BLOCKED | ERROR; Chromium runtime lacks libnspr4.so; no bypass |
| Live two-account API isolation | BLOCKED | Two real QA tokens unavailable; UI fixtures do not count as owner-isolation proof |
| Physical Android | PLANNED | Chromium touch/Android/foldable emulation only |
| Donchian promotion | BLOCKED | No independent PIT OOS/server admission; insufficient closes; eight other strategies remain SOURCE_ONLY |
| New Decision Card / Challenge / Risk form | PLANNED | Reuse/acceptance specification only |

Published staging:
[veto-charts-v123-release-qa.onrender.com](https://veto-charts-v123-release-qa.onrender.com).
The already merged V123 branch was fast-forwarded to the QA candidate without
rewriting history. Auto-deploy remains off. Its service build command, secrets,
auth, schemas and domain were not changed. The existing build ran Memory/
bridge/native tests, full TypeScript, build/bundle checks and mandatory V109
Chromium smoke. The public `qa-status.json` confirms the exact SHA and PASS.
It correctly keeps `productionQa:NOT_CERTIFIED`; the wider local QA receipt
and live browser verification are separate evidence.

Actual HTTP checks returned 200 for `/`, `/veto-charts/`, `/account` and
`/qa-status.json`. Remote browser verification additionally exercised the
actual deployed Account → Lab bundle at five widths. Auth was an explicitly
synthetic UI fixture; candle inputs were recorded venue responses. This does
not certify email delivery, two-owner RLS or current market profitability.
The managed environment's supplied proxy was required for remote Node/Chromium
networking; TLS verification remained enabled.

[Full command log](evidence/release-production-qa-20261111.log) and
[staging browser receipt/screenshots](evidence/registry-staging-20261111/results.json)
are retained. Existing screenshot/history files were restored after QA; new
evidence uses separate paths. The final report commit changes documentation/
evidence only; the tested/deployed application remains `48162c83`.

Staging rollback: use Render's retained prior deploy
`dep-dbq0fm0n74is739b8jr0` / SHA `5ad1bbc1` via the existing service's rollback
or specific-commit deployment controls, then verify its resulting LIVE SHA.
No schema or external state requires reversal. Do not move the QA branch
backwards or roll back production for this static preview.

**Merge readiness: BLOCKED; keep #761 Draft.** The next release action is
owner resolution of Actions startup plus real two-account authorization QA,
then a genuine successful hosted gate. Local/staging success is not a fake
replacement check. Production subscription, usage, revenue and trading
performance metrics were not improved or measured by this stage.
