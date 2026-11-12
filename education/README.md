# VETO ACADEMY — REAL TRADING

**Status:** editorial foundation / public preview. This is an extension of the existing VETO decision-command product; do not create a new application or bypass existing risk gates.

## Editorial and product contract

- Book name: **VETO — REAL TRADING**; RU «Финансы без розовых очков», EN “Finance Without Illusions”, HY «Ֆինանսներ՝ առանց պատրանքների».
- Motto: **The Market Owes You Nothing**.
- Book and course are distinct: reading develops understanding; lessons and simulations test comprehension.
- RU is the editorial source draft; EN and HY are adapted editions. Never label an untranslated or abbreviated chapter “complete”.
- Canonical manuscripts: `education/book/{ru,en,hy}/`. Site reader imports the corresponding Markdown as text — don't keep another editable copy inside React.
- Editorial rules: `education/editorial/manifesto.ru.md`.
- Roadmap and publication statuses: `education/editorial/outline.md`.
- Sources and limitations: `education/research/source-register.md`.

## Delivery rules

1. Every claim about real-world data gets an identified source, date, population, and limits.
2. Every example must distinguish **illustration**, **hypothesis**, **backtest**, and **observed outcome**.
3. Do not publish marketing that implies guaranteed profits or occupational qualification.
4. Explain risk of debt-financed trading, margin, liquidation, counterparty exposure, and financial distress.
5. Keep courses and labs behind clear draft/coming-soon labels until a working implementation exists.
6. Book versions get editorial review for terminology and financial accuracy. Armenian requires human language review before being declared final.
7. Site preview is free and does not require an exchange connection, deposit, or subscription.
8. Do not bundle trading execution, API secrets, custody or live financial advice into the academy.

## Publishing workflow

Research memo → Russian draft → maths and factual review → source verification → EN/HY adaptation → native-language review → preview → final release → PDF/EPUB. Any correction to a claim or formula creates a translation parity task.

## Initial routes

`/academy` — Academy front page, book/course/lab status; `/academy/book` — reader with RU/EN/HY selector and local reading progress.

## Charts standalone educational release — November 2026

The Charts product's separate Vite/Render artifact now mounts the same canonical Academy manuscripts and existing Foundation, Professional and Quantitative experiences at:
`/academy`, `/academy/book`, `/academy/foundation`, `/academy/professional`, and `/academy/quantitative`.
These routes are lazy-loaded in `review/charts/main.tsx`; the book, course and lab implementation remains in `src/routes/academy*.tsx` / `src/components/academy`. No duplicate manuscripts or trading logic were created.

The book now comprises a founder-narrative prologue (ID 00), the original 33 draft chapters (01–33), and two new narrative/research chapters (34–35) in RU/EN/HY. Prologue and new chapters are **editorial drafts**, not verified autobiography. Private financial/family information is intentionally excluded. English/Armenian adaptations need native editorial review. Previously saved reader progress uses unchanged keys.

Discovery, Evidence Review, Falsification and Forward Paper are not exposed from the Charts standalone Academy until their complete routes and infrastructure are safely ported. They remain in the Intelligence application.

The full book (target 500–700 pages) and course (target 80–100 hours) **are not finished**. A chapter preview and a working editorial pipeline are the first deliverable.

## Reader release: local chapter milestones (October 2026)

- Reader displays which chapters readers **explicitly mark as read**. This is a reading milestone, **not** a quiz pass, educational certificate, or evidence of financial competence.
- The chapter-progress bars, last-opened chapter and completed chapters are stored in the current browser only; nothing is sent to VETO, an exchange, Supabase, a trading account, or an analytics service.
- Completion is distinct for RU, EN and HY because these are differently edited manuscript versions. Previously stored V3 per-chapter progress and last-opened chapter remain readable.
- If the browser clears storage, is blocked from using it, or the reader switches devices, the milestones are not transferable. Readers can mark a chapter unfinished. Full account sync/export is **not** promised.
- Reader recognizes numbered and bullet-list exercise blocks as semantic lists. This does not turn manuscript Markdown into a fully-featured publishing engine; tables, bibliography and full typographic QA remain on the editorial roadmap.
- Chapter 01 was reauthored as a literary opening, not a course advertisement: it now begins with a fictional scenario about being correct on price direction yet losing capital. The trilingual editions distinguish illustration from evidence, explore price-path and leverage risk, keep no course pitch or lesson exercises in the opening, and retain factual source notes. English and Armenian still require native editorial/financial-terminology review before being marked final.

## Foundation learning path (formative beta, October 2026)

`/academy/foundation` is a real reader-to-lab study journey inside the EXISTING VETO app. It links all nine existing Foundation lesson outlines (001–009), all 30 draft book chapters and the corresponding nine working educational labs. The short on-page teaching briefs, research tasks and single-question formative self-checks are localized RU/EN/HY; longer Foundation instructor manuscripts in `education/course/foundation` remain primarily English editorial drafts. This is not a completed 80–100-hour curriculum and is not a professional trading credential.

The navigation shows 9 units and saved **formative check milestones**. A correct answer grants one local study marker, not qualification or educational exam certification. Answers are replayable; wrong options receive explanatory feedback, and a user can study later units in any order. No account, trading, wallet, Supabase, telemetry, grades server, or monetization is used. Browser storage is per language and device; if storage is unavailable, markers are session-only.

Editorial acceptance still requires an expert verification of figures, translations (especially HY), links and sample assumptions. The existing /academy/book reader, protected VETO workspaces, trade bot and market service are unchanged. Test with `npm run test:academy`, typecheck, production build and real browser QA including keyboard navigation/280px outer Fold/200% zoom.

The build pipeline now generates TanStack route types BEFORE the TypeScript prebuild check, using the same installed router generator as the Vite plugin; no generated `routeTree.gen.ts` manual patch.

## Professional Casebook preview — October 2026

The existing Academy now includes a **read-only Professional research casebook** at `/academy/professional` with three synthetic, parameterized cases:
1. Order-book depth: sorted fixed asks, exact fills, partial-fill remainder, VWAP, bps of adverse execution price and fees applied only to filled notional.
2. Linear long perpetual: modelled exposure, hypothetical adverse P&L, two fees, signed funding, and an explicitly **null** liquidation price. It does not model whether a real venue would have closed earlier.
3. Strategy turnover: illustrative fixed-notional gross minus simple fee points and benchmark comparison; always **NOT STATISTICALLY VALIDATED**.

The authored Russian educational instructor manuscript is `education/course/professional/casebook.ru.md`. RU/EN/HY have localized on-site scenario explanations and input/result labels but **EN/HY are not complete translated books**. A human native-language review remains a release gate.

Readers can explicitly export their own Markdown research note **locally** with `SYNTHETIC EDUCATIONAL SCENARIO` / `LOCAL UNVERIFIED` labels. Export is an opt-in browser-only action: no uploads, no wallet connection, no data purchase, no saved student submissions, no login or investment advice.

The path is a **three-case beta**, not a full Professional curriculum, accreditation, validated market research, live historical execution replay or price/profit prediction. Existing VETO trading bot, authorized portfolio APIs, Supabase, billing and exchange services remain untouched. Verify actual mobile/Fold/desktop appearance independently; Vercel READY alone is not visual/device proof. New pure-model tests are required by `npm run test:academy`. The separate GitHub Actions `startup_failure` remains unresolved and is NOT characterized as a successful workflow.

## Quantitative research lab 010 — first scientific-method pilot (October 2026)

The existing Academy now links a trilingual **Quantitative beta** via `/academy/quantitative`. It is a **new educational route inside VETO**, not a standalone product, live trading model or an integration of unverified research into the VETO decision/bot backend.

The interface offers a deterministic synthetic demo and **user-chosen local `timestamp,close` CSV only** (140–5000 strictly regular UTC bars). Gaps/duplicate or nonpositive prices fail closed. No CSV uploads, market-provider/API calls, private keys, wallets or trading actions are included. The source label and report explicitly say that CSV formatting cannot authenticate a venue.

**Protocol locked in source:** only past log returns (lookback 10/20/40), 60% chronological train portion, train-only median threshold of trailing population volatility, later 40% OOS descriptive group comparison of next bar's *absolute* log return. No directional trade is generated. Any group with fewer than 10 observations triggers `INSUFFICIENT_GROUPS`.

**Uncertainty illustration:** 400 deterministic, circular 10-pair OOS block bootstrap replications (seed 42); 5th/95th percentiles are shown as an exploratory 90% resampling range **only when possible**. The range is not a calibrated p-value, multiple-testing correction, causal effect or reliable confidence interval under arbitrary nonstationarity. UI always says `NOT STATISTICALLY VALIDATED`. Every rerun within the page session warns that the holdout was viewed and is reused. This warning cannot certify the absence of selection in other sessions.

A Russian editorial methodology chapter resides at `education/course/quantitative/protocol-010.ru.md`. RU/EN/HY interface copy is preliminary and all language parity/technical text requires expert review. The fuller book remains editorially incomplete (33 manuscript drafts) and Quantitative is **one experimental lab**, not a complete degree or research program.

QA: `tests/academy-quant-volatility.test.mjs` enforces train-only threshold, correct future label timestamps, fixed cadence, null-group handling, deterministic bootstrap and memo provenance; it participates in `npm run test:academy` and prebuild. Verify 280px/Fold/mobile/desktop in an actual browser independently of Vercel build; GitHub Actions startup_failure is an independent unresolved platform defect. No change to VETO financial backend or user accounts.

## Discovery Bench 011 — evidence-first candidate evaluation (October 2026)

A **read-only, user-triggered educational hypothesis comparison** is now implemented at `/academy/discovery`, linked from the existing Academy, Quantitative Lab 010 and public Financial Frontier journal.

The exact scope: fixed candidates `EWMA_FAST_035`, `EWMA_SLOW_008` and `SMA30_ABS_RETURN` predict the **magnitude** of the next log-return, never its direction. The preregistered baseline is `SMA10_ABS_RETURN`. A training-only 60% chronological segment selects the candidate by minimum MAE; the remaining ~40% supplies one descriptive OOS comparison with matched timestamps, an early/late drift check, a deterministic 400-replicate 10-observation circular block resampling *illustration* and transparent failure/inconclusive/not-validated outcomes. The result can be worse than baseline and such losses are shown, not hidden.

Actual source choices: deterministic synthetic demo, 200–5000-bar uniform-interval local CSV or manual public read-only BTC/ETH/SOL perpetual hourly history from **existing** Hyperliquid (~500 hours) / Binance USDⓈ-M (~180 days) education loaders. Data authentication, contract equivalence, trading costs and actual profitability are not established. Provider geo/CORS/rate errors surface explicitly; unavailable data are never fabricated or silently substituted.

The reproducible, versioned local JSON research capsule contains source observations, protocol parameters, all three training candidate MAE results, selected candidate and OOS summary; browser SHA-256 **cannot** authenticate venue source. Import recalculates the model and permanently downgrades to `UNVERIFIED LOCAL SOURCE`, with automatic promotion and trading disabled. No direct posting to Financial Frontier, cloud persistence, private keys, live trading or automatic model updates.

The Russian full methodological chapter is `education/course/quantitative/protocol-011.ru.md`; the RU/EN/HY web UI translations are drafts requiring native review. The new module remains an **educational proof-of-method**, not a full automatic hypothesis-discovery engine, statistically validated alpha, peer-reviewed financial result, finished Quantitative curriculum or scientific law.

New regression tests `academy-discovery-bench.test.mjs` and `academy-discovery-capsule.test.mjs` are included in `npm run test:academy`, covering train/test segregation, future-price invariance, baseline defeats, fixed model roster, irregular UTC failures, capsule integrity and tampered/re-signed attempts to enable execution. Vercel production prebuild evaluates the typecheck and tests. Browser/device visual QA, target-region live data access, GitHub Actions startup_failure and dependency audit warnings remain separate, unresolved checks.

## Discovery Registry 012 — locally tracked preregistration and negative trials (October 2026)

`/academy/discovery` now offers **a browser-only hypothesis registration and evaluation journal** embedded in Discovery Bench 011. A hypothesis must include a falsifiable title, null hypothesis and explicit rejection criterion. It is bound to a SHA-256 digest of all UTC close/time pairs, regardless of the displayed file/source name. After selecting a registration, the next user-triggered Discovery run writes a local evaluation event containing the exact protocol ID, candidate and baseline results and the outcome, including **NO_IMPROVEMENT**.

The journal records all initiated runs, including **UNREGISTERED** attempts. Local status labels distinguish `LOCAL_PREREGISTERED_UNVERIFIED`, `EXPLORATORY_REUSE_OR_POSTHOC`, `DATASET_MISMATCH` and `UNREGISTERED`. Reusing the exact data in the same browser journal, even after page reload or renaming the CSV, is never labelled first-blind OOS; same-session rereads also force exploratory status. Registrations made after known examination are marked post-hoc. Imported Discovery capsules remain separately marked as unverified replay.

Implementation `src/lib/academy-hypothesis-registry.ts` uses versioned sequential browser-local events with previous-hash references and per-event SHA-256. This is useful for accidental corruption and local consistency only: **anyone controlling the browser can rewrite and rehash the entire chain**. Therefore this is **NOT** an independently timestamped, tamper-proof, institutional preregistration, trusted data source, complete audit, legal record or publication to Financial Frontier. There are NO autonomous monitoring tasks, live trading, accounts, server writes, new environment keys or financial order capabilities. Browser storage may be erased; a manual JSON export is offered. Evidence packets containing source observations must be exported separately for full independent reproduction; the registry alone only stores the dataset fingerprint and mathematical summary.

New `tests/academy-hypothesis-registry.test.mjs` participates in Vercel prebuild and guards duplicate IDs, wrong dataset bindings, post-hoc reuse on reload, fail-closed corruption, missing hypothesis references and an explicit user-rehashed forged summary which is **deliberately not presented as externally verified**.

A substantive Russian research methods lesson is `education/course/quantitative/protocol-012.ru.md`. Trilingual interface copy is beta and still requires native language + mobile/keyboard/assistive-technology validation. Institutional research provenance, independent peer review, multiple-testing correction, actual OOS embargo, documented complete attempt count and bot promotion authority are **not implemented**.

## Replication Gate 013 — strictly later, frozen-model confirmation (October 2026)

An additional `/academy/discovery#replication-gate` panel now allows a user to **freeze the exact training-selected Discovery 011 candidate before supplying a separate, chronologically later dataset** (200–5000 rows, strict regular time cadence). There is no new application, background job, paid data feed, exchange account, private key, database, VETO Trade Bot permission, or capital/execution change. Frozen algorithm selection remains the one from Discovery 011 and it cannot be retuned on the new data.

The independent-file intake is deliberately fail-closed: confirmation must start **strictly later than the final timestamp of the entire original source**, have the exact same cadence, and if both source series self-identify as `venue`, agree on exchange, instrument and perpetual contract. User CSV origin is **not authenticated**. A clearly labelled deterministic synthetic future is available **only when the original source is also synthetic**, solely to verify mathematics and UI; it is not real-market evidence. Failed provider availability and absence of genuinely unseen historical data remain real constraints.

At every confirmation time `t`, the baseline SMA10 and the frozen prior-trained winner EWMA_FAST_035 / EWMA_SLOW_008 / SMA30 predict `100·|ln(P_(t+1)/P_t)|`; the first 40 confirmation observations are warmup. Paired MAE, early/late segment drift, clear negative results and a highly-qualified diagnostic are displayed.

The diagnostic aggregates non-overlapping 10-bar error differences, computes the **conditional** one-sided Binomial(`n`,0.5) tail for positive block averages, and multiplies by an **illustrative Bonferroni family size** with minimum three candidates and currently visible browser attempts. This procedure **cannot certify significance**: symmetry and independence of block-average loss signs are not verified, the null of zero expected improvement need not give Bernoulli(1/2) signs, the full historical search family is unknown, and authentic/source-blind future data cannot be enforced. The UI repeatedly displays these limitations. Any result remains `NOT_INDEPENDENTLY_VALIDATED`, `tradingAuthorized:false`, `autoPromotion:false`.

Local-only reuse history stores SHA-256 of confirmation time/price pairs and warns when known data are reused. Browser storage may be altered, reset or denied; in those cases the interface explicitly warns that it cannot establish independence. The user can export a self-described JSON review report containing raw confirmation closes, frozen plan, selected metrics and disclaimers. It is not cryptographically attested, independently timestamped, or automatically submitted to Financial Frontier.

See the full Russian methodology `education/course/quantitative/protocol-013.ru.md`, and deterministic tests `tests/academy-replication-gate.test.mjs`, included in `npm run test:academy`. The RU/EN/HY UI copy is beta. Real browser/mobile/Fold accessibility, external source licensing, and independent validation must be completed before stronger claims.

## Evidence Review 014 — adversarial reproduction desk (October 2026)

The existing Academy and Financial Frontier research method chain now includes a **human-triggered, trilingual RU/EN/HY, browser-only** `/academy/evidence` route, linked from both the Academy landing page and Discovery Bench 011/Replication Gate 013. Reviewers upload **two distinct JSON artifacts** exported by the existing workflow: a `Discovery Capsule 011` with original time/close observations and the `Replication 013` report with new price observations, frozen model and numerical outcome. Nothing is uploaded to a server, signed, transferred to Financial Frontier or promoted to production strategies.

New `src/domain/education/evidence-review-014.ts` independently:
1. Recalculates Discovery 011 SHA-256 and train/OOS model selection using raw prices.
2. Reconstructs the original training winner, training MAE, cadence and complete original time boundaries and compares with the frozen Replication 013 plan.
3. Enforces that the second dataset begins **strictly after the last source observation** and has uniform cadence, positive finite prices, and bounded row counts.
4. Recalculates all future-only paired forecasts, baseline/frozen-model MAE, early/late changes, conditional block-sign illustration and declared familywise Bonferroni multiplier from the second supplied dataset.
5. Rejects claimed orders, trading authorization, auto-promotion, artificial peer-review authority, mismatched models, forged summary metrics, invalid source labels, altered prices, unsupported protocols, malformed JSON and source overlaps.
6. Produces a **local read-only review receipt** including fingerprints of the exact two files, a seven-item mathematical/governance reproduction checklist, four explicitly **NOT_ATTESTED** external facts and a final SHA-256 local review receipt checksum.

**Hard scope boundary:** This does **not** attest public market price origin, data licensing, exchange contract identity, truly unseen holdout, full historical attempt family, correct inferential assumptions, profitability, trading authority, peer review or independent immutable timestamp. A researcher can forge prices and produce two numerically self-consistent files, which the verifier cannot authenticate as real-market science. Review status is strictly `MATHEMATICALLY_REPRODUCED_UNVERIFIED`, never `VALIDATED_ALPHA` or `TRADE_APPROVED`. Checksums are evidence of content *consistency*, not proof of external truth.

New `tests/academy-evidence-review-014.test.mjs` is in `npm run test:academy` run by Vercel production builds. A substantial methods chapter is `education/course/quantitative/protocol-014.ru.md`. Native language translation/visual accessibility, hardware UX tests, external source attestations, server-side audit and professional scientific peer review remain open.

## Scientific Research OS / Private Receipt Vault 015 — real owner-scoped database persistence (October 2026)

A **small, genuine centralized persistence step** now exists at `/academy/evidence#research-vault`. Evidence Review 014 still performs its full independent **mathematical replay locally** from two user-supplied files; after it succeeds, a signed-in VETO member may **explicitly opt in** to storing only a **small review-receipt metadata record** in the actual VETO production Supabase Postgres database. Records persist beyond the current browser and can be viewed by the same account on other devices.

SQL migration `supabase/migrations/20261010150000_frontier_private_review_receipts.sql` creates **public.veto_frontier_review_receipts** with a server-generated UUID, owner UUID from `auth.uid()`, Postgres server `created_at`, fixed scientific protocol, hashes of the review + the two locally inspected files, selected fixed model, sample counts, MAE metrics, descriptive outcome and declared number of previous attempts. No raw candle arrays, uploaded source text, trading keys, access tokens, free-form author claims, other user data or credentials are persisted.

**Mandatory security boundary:** RLS enabled + forced; authenticated users SELECT exclusively their own rows and may INSERT only the 12 whitelisted metadata fields; INSERT ownership is derived from verified Auth context. All `anon` privileges revoked. No browser role UPDATE or DELETE; `unique(owner_user_id,receipt_sha256)` deduplicates exact submissions and DB indexes support owner history and grouped study lookups. The table is append-only **with respect to browser users**, NOT blockchain immutable, not independent of DB privileged admins and not separately signed by reviewers. A Postgres server timestamp attests only *when the user submitted the receipt*, not the experiment's earlier preregistration.

**Critical epistemic rule:** Even though the record sits in a real DB, the client is permitted to submit a self-declared receipt from its own code. RLS enforces user isolation and immutable *client permissions*, **not** independent source authentication or server-side scientific verification. These records are forcibly classed `USER_SUBMITTED_MATH_REPRODUCED_UNVERIFIED`, with database constraints rejecting any `source_authenticated`, `independently_peer_reviewed`, `trading_authorized` or `auto_promotion_allowed` boolean set to true. There are no genuine third-party reviewer signatures, no WORM guarantee against privileged administrators, no peer-review role, no automatic Frontier science journal publication and no integration with VETO's capital/risk/execution engines.

The browser UI is entirely optional: visitors without accounts can keep using the local Evidence Review. The private-vault feature requires a verified Supabase Auth account, provides a sign-in link, explicit save action, duplicate handling and private history. Failure or unavailability of database access does not block the math reviewer. The UI supports RU/EN/HY beta copy. Regression `tests/academy-research-vault-015.test.mjs` verifies exactly which 12 fields leave the device, fail-closed unverified review classification, the RLS/GRANT SQL contract, and forbids accidental bot authority elevation.

A full independent **scientific institution** still needs authenticated server-side replay of raw evidence using licensed sources, reviewer identity and signatures, durable source provenance, true research attempt registration, external timestamping, audit and data-retention policy. The receipt-vault milestone does not claim these capabilities.

## Scientific Governance 016 — account-addressed limited reviewer workflow (October 2026)

The existing private Research Vault 015 is extended with **an account-addressed metadata review invitation inbox and append-only responses** at `/academy/evidence#research-vault`. A signed-in owner can choose a previously archived **UNVERIFIED** receipt, paste another VETO account UUID voluntarily provided by that person, and invite the account to review **only the receipt fingerprint**. Email discovery, public browsing of users, raw exchange prices and automatic sharing of confidential study files are deliberately absent. The invited VETO account can respond once with one of four **limited** dispositions: `DECLINED`, `INSUFFICIENT_EVIDENCE`, `METHOD_LIMITATIONS_NOTED`, `METADATA_READ_UNVERIFIED`, plus an optional bounded plain-text note. There is no approved, certified, proven-alpha, trade-enabled or independently-peer-reviewed verdict.

**Dedicated production migration** `supabase/migrations/20261010180000_frontier_governance_reviews_016.sql` creates:
- `public.veto_frontier_review_requests` with database-generated owner UUID and server timestamp; a strict receipt+owner+hash match required by INSERT policy; owner and invited account may read, others cannot. Self-invitations rejected, duplicate invitations for a receipt/reviewer prevented.
- `public.veto_frontier_review_responses` with database-generated reviewer UUID and server timestamp; only the named invited account can INSERT a single response; owner and invited reviewer can read it. No browser UPDATE/DELETE permissions. Reviewer qualification and independence are **not authenticated** beyond distinct account identifiers.

**Privacy and threat model:** RLS and column-specific grants enforce participant-only disclosure and immutable-from-browser submitted facts. An attacker with administrative database privileges is not bounded by these application policies. Other login UUIDs are not guaranteed to correspond to independently qualified human scientists and may be controlled by the same person. The invite contains a receipt hash and account IDs only; it does not let reviewers access original source files, run original algorithms again or prove that markets produced the data. Written notes are the reviewer's **self-submitted account opinion**, not peer-review certification, and are explicitly stored with `ACCOUNT_SUBMITTED_OPINION_UNVERIFIED`, `independently_verified=false`, `source_authenticated=false`, `trading_authorized=false` DB CHECK restrictions.

This milestone connects real signed-in member workflows without changing live trading, guardrails, portfolio, model authority, VETO Trade Bot, Supabase service keys or Financial Frontier public scientific ledger. `tests/academy-review-governance-016.test.mjs` exercises testable owner/reviewer and fail-closed schema gates. For a true scientific peer-review program, later introduce verified independent institutional reviewer identities, ethics/conflict-of-interest controls, researcher consent for source-data sharing, genuine raw-data server recomputation, append-only externally attestable audit and formal scientific editorial approval. This version is *intentionally narrower*.

## Scientific Provenance 017 — server-side public source refetch, independently recomputed math (October 2026)

A new `/academy/evidence#server-provenance` panel connects an already selected Discovery 011 research capsule to an **authenticated, server-executed source check**. The VETO server refuses synthetic/Hyperliquid/anonymous submissions and accepts only a Discovery 011 capsule that has successfully replayed its fixed baseline model mathematics, contains 200–750 consecutive *completed hourly bars*, and explicitly self-identifies as Binance USDⓈ-M BTC/ETH/SOL perpetual 1h.

**Actual source check:** The server constructs a fixed allowlisted HTTPS URL to Binance's unauthenticated **USDⓈ-M perpetual `/fapi/v1/klines`** for precisely the requested UTC candle timestamps, obtains the provider data under timeout/body-size limits, compares every bar's open/close time and close price with the uploaded source, and reruns the entire Discovery 011 algorithm using the newly fetched close values. **Any divergence is a rejection**: missing candles, bad OHLC, partial response, Binance geo restriction/HTTP 451 or 429, malformed API JSON, mismatched candle timestamp, stale/incomplete hourly original source, wrong supplied conclusion or unavailable network. There is **no synthetic fallback and no order/portfolio/private market endpoint**.

The original Binance browser history loader can import more than 4,000 hours and exceeds the bounded single-request server gate; the trilingual UI transparently allows creation and export of an entirely **new 500-hour Discovery research capsule** using the final 500 bars. This is a new mathematical experiment and must NEVER be described as server proof of the full earlier 4,320-hour research report. The new study's original raw closes stay within the user's browser and are transmitted once over same-origin HTTPS only when the user explicitly requests authenticated server verification.

The returned **`SERVER_REFETCH_MATCHED_UNATTESTED`** receipt includes the sample count, first/last UTC timestamps, SHA-256 of the source series, selected model, bounded mathematical outcome, and the server observation clock. It explicitly hardcodes `sourceDigitallySigned:false`, `reviewerIndependence:false`, `blindHoldoutAttested:false`, `statisticalValidation:false`, `canTrade:false`, `automaticPromotion:false`. **No independent digital signature, archival persistence, licensing proof or provider-signed historic dataset is obtained.** The current live public Binance API is an independently queried second technical source of values, but API answers may be mutable over time and user-accessible local receipt files can be rewritten and re-hashed. Server outputs are not automatically persisted to Supabase or publicly published.

`src/domain/education/server-source-replay-017.ts`, `src/routes/api.frontier-provenance.ts`, and `src/components/academy/server-provenance-017.tsx` implement the split between strict server validation and explicit private browser controls. `tests/academy-server-source-replay-017.test.mjs` uses deterministic mocked provider responses to test SHA/replay, all-or-nothing bar matching, incompatible data and unavailable real providers, with no mocked endpoint ever claiming to have fetched a live exchange. Research methodology: `education/course/quantitative/protocol-017.ru.md`.

**Next release safety debt:** real server-to-Binance availability in the deployed Vercel region, account-to-account end-to-end UI tests, stronger per-account rate quotas and provider licensing/retention agreements remain unverified. No private keys, service-role database grants or trading mechanism changed.

## Adversarial Falsification 023 — challenge a frozen model with five explicitly artificial OOS scenarios (October 2026)

A new **trilingual RU/EN/HY graphical** research route is available at `/academy/falsification` and linked from the existing Academy landing page and Evidence Review desk. It accepts the existing public read-only Binance USDⓈ-M/Hyperliquid BTC/ETH/SOL history loaders, user-provided CSV or the visibly synthetic demonstration. Market fetch errors do not silently trigger a fake fallback.

The new `src/domain/education/falsification-023.ts` first selects the fixed Discovery 011 winner from its original 60% training history, then **only after the train boundary** constructs five deterministic counterfactual, **SYNTHETIC** OOS stress paths: +80% log-return amplitude, −55% amplitude, one isolated +8% close-price shock, a stale close every 47 bars, and bounded sine-based noise. A sixth row is the unmodified original control. Each case recomputes train metrics and rejects any discrepancy in the frozen candidate or train table, preventing accidental future leakage or retuning. It reports six observed OOS baseline-versus-frozen MAE comparisons, first/second-half fragility, original result, count of losses to baseline, ineffective stresses for flat histories, an inspectable negative-result table and two responsive graphs. A local JSON report is optionally exported; **no new server persistence, exchange order, bot integration, or peer review authority is introduced.**

Stress data are hypothetical edits of an *already examined* holdout, so these five counterfactuals are **NOT five independent confirmations, statistically valid bootstrap samples, provider-attested true prices or proof of profitable/validated alpha**. `runFalsification023` always returns `allSynthetic:true`, `independentlyReplicated:false`, `sourceAuthenticated:false`, `blindHoldout:false`, `statisticalValidation:false`, `canTrade:false`, `automaticPromotion:false`, and `DESCRIPTIVE_PERTURBATION_SENSITIVITY_ONLY`. In the UI all simulations remain conspicuously marked synthetic even when the input history was read from a live venue.

Full methodology `education/course/quantitative/protocol-023.ru.md`. Regression tests `tests/academy-falsification-023.test.mjs` are included in the standard Academy production prebuild and cover deterministic repetition, frozen train selection, negative flat-history behavior, chronological validation, no raw source mutation and no false trading authority. Field visual/mobile QA and multi-session source availability require further hands-on checks.


## Literary book release — 12 October 2026

The reader now includes **33 draft chapters in RU/EN/HY**. Chapter 01 is the established literary opening; Chapters 02–03 have been rewritten as story-led analysis; Chapters 31–33 form Part X, **The Price of Choice**, addressing execution liquidity, third-party capital ethics and choosing not to trade. All case characters are fictional, financial calculations are labelled as illustrative, and the new chapters retain their source keys. The reader and academy landing reflect 33 chapters and Part X; local per-language completion storage accepts IDs 31–33. Other teaching tools and existing Foundation curricula are not expanded or re-numbered by this editorial change. Final publication still requires human fact checking, financial/legal review where needed, and native-language editorial review (especially Armenian).
