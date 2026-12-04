# UHI completion registry — commercial addendum 2026-12-03

Baseline PR #1044, head 391a2d23e8494408e8d38f2dafb297c5ead895c3. Preserve Native AI Work (#1045) and Global/Mobile separate branches. Status is source-level, not deployment certification.

| ID | Scope (original + addendum) | State |
|---|---|---|
| UHI-001 | mode/depth native-first policy | code; not active |
| UHI-002 | general/financial/auto, history, knowledge gaps | partial; persistent native route + opt-in verified consumer gateway, no general generator |
| UHI-003A | server provisional plan economy, fee allocation, catalog discovery and cost candidate filtering | code; no live catalog receipt |
| UHI-003B | exact model allowlist, endpoint streaming/tool/structured capability, benchmarks, live server entitlement read | partial; pure admission filter, no attestation store or entitlement bridge |
| UHI-004 | atomic wallet, grants, welcome, purchased credits, settlement, refunds, idempotency, concurrency, immutable ledger, expiry | partial; proposed wallet SQL plus gated consumer read API; SQL not applied or executed |
| UHI-005 | approved OpenRouter execution, cost receipts, failover, compression/cache/reuse, budget protection | partial; global hold + dispatch SQL, text/SSE adapters, generation lookup and failover policy, no live wiring |
| UHI-006 | history, streaming, stop/retry, evidence, voice/documents | partial; internal SSE, native persistence and opt-in authenticated consumer gateway |
| UHI-007 | wallet UX, conversion, shared web/mobile/CoPilot, premium response and retention | partial; gated read-only web wallet, Charts membership projection, indicative plans/packs and disabled model/depth preview; no AI checkout or hybrid execution |
| UHI-008 | founder revenue, costs, profitability, growth, budget alerts, calibration | partial; founder budget proposal/API, forecast panel, offline cohort and cost calibration engine; no live revenue/retention metrics |
| UHI-009 | live 30-step commercial acceptance and rollback | partial; source audit and isolated regression, live gates HOLD |

Payment reuse: consumer src/lib/veto-charts-billing.server.ts, vc_billing_orders and vc_billing_memberships; authenticated provider recheck and atomic RPC. Institutional $99 plan is not the consumer product. Consumer Research checkout is currently unavailable; manual renewals; never activate from payment redirect. Audit current production schema and entitlement bridge before grants. No change to merchant flags, prices, or daily quota in this tranche. Existing 30/day native quota must be replaced for paid customers only after wallet/admission enforcement is active, not removed prematurely.

CEO values provisional: FREE/PLUS/PRO/RESEARCH 50/3000/9000/35000 credits, $0/$19/$49/$199; $0.05/$3/$9/$35 external target inclusive of allocated funding fee. Welcome 7 days, 100 credits/$0.10. Packages 1000/$3.99, 5000/$15, 10000/$29, 25000/$69. No hard-coded message limits. Existing customer terms not retroactively modified. Mode restrictions are policy labels, not enforced limits until entitlement/wallet integration. 1 credit = $0.001 target cost, no monetary redemption. Funding fee default 550 bps, $0.80 minimum, configurable; distinguish credited balance from total cash charged. $15/$20/$15 allocation assumes $50 credited before fee; actual owner charge or balance must be reconciled. Alerts $25/$15/$5. No paid requests or auto-refill.

Commercial acceptance 1–30: registration/email/welcome/free (pending); OpenRouter/native-hybrid/modes/depth/streaming (pending); reservation/settlement/concurrency/cancel/failure/exhaustion (pending); upgrade/payment/activation/renewal/refund/packs (pending); cross-device/two-account/dashboard/global budget/mobile/evidence/low-balance/security/rollback (pending). Do not infer acceptance from existing tests. No real metrics fabricated.

OpenRouter docs: https://openrouter.ai/docs/api/api-reference/models/get-models ; https://openrouter.ai/blog/tutorials/any-coding-agent/ . Model catalog parser uses live API schema, but no network probe or actual selected model approved. Model IDs live in server allowlist, no client hardcoding. Actual usage receipt must include all billed components; text estimate is not guaranteed cost. Full cost calibration within owner-approved test budget, up to 1000 requests; no automatic spending.

Config: VETO_UHI_ECONOMY_JSON optional server override; VETO_OPENROUTER_CATALOG_ENABLED default off; OPENROUTER_API_KEY secret only. No secrets committed. No DB change, payment activation, deployment or new resources. Tests added, execution pending.


See UHI_PHASE_3B_4A_20261203.md for current tranche and explicit remaining gates.

See UHI_PHASE_4B_20261203.md for new gates.

See UHI_PHASE_5A_20261203.md for external transport and remaining execution gates.

See UHI_PHASE_5B_20261203.md for dispatch and reconciliation gates.

See UHI_PHASE_5C_6A_20261203.md for streaming and failover gates.

See UHI_PHASE_6B_20261203.md for integration, tests and remaining acceptance.

See UHI_PHASE_6C_20261203.md for consumer gateway admission and remaining acceptance.

See UHI_PHASE_6D_20261203.md for read-only wallet and QA blockers.

See UHI_PHASE_7A_20261203.md for commercial preview and remaining acceptance.

See UHI_PHASE_7B_20261203.md for confirmed Charts membership and indicative packs.

See UHI_PHASE_8A_20261203.md for founder reporting, assumptions and QA gates.

See UHI_PHASE_8B_20261203.md for event provenance, cohort methodology and offline calibration.

See UHI_PHASE_9A_20261203.md for acceptance gates, verified regression and release blockers.

See UHI_PHASE_9B_20261203.md for provider identity regression and generation binding SQL proposal. Release remains HOLD.

See UHI_PHASE_9C_20261203.md for SQL source repair and isolated dispatch adapter tests. Live database and runtime integration remain HOLD.

See UHI_PHASE_9D_20261204.md for internal orchestrator, isolated regression results and remaining release gates.

See UHI_PHASE_9E_20261204.md for the trusted-projection candidate issuer and its remaining entitlement, consent and persistence dependencies.

See UHI_PHASE_9F_20261204.md for proposed atomic response recovery, separate storage permission and native memory boundary.

See UHI_PHASE_9G_20261204.md for the internal response-settlement callback integration and remaining API/runtime release gates.

See UHI_PHASE_9H_20261204.md for default-off authenticated response recovery API; live acceptance remains HOLD.


### UHI-009I — first runtime safety tranche (2026-12-04)

Source changes a9b84633cf47754e01b812045be3ba66493ec1ad and 1da3487fb70b27981bb8a2c5d9f181000942fdec: release only a known new ready reservation when transport setup or revalidation raises before a claim is attempted; do not retry cancellation after ambiguous acknowledgement. Confirmed cancellation returns DISPATCH_DENIED; ambiguity remains RECONCILIATION_REQUIRED. Existing claim uncertainty and no inference retry preserved. Five regression tests added (not executed in this tranche). CI query for 1da3487 returned no pull_request workflow runs and a failing Vercel isolated-QA status with build-rate-limit URL. No migration, activation, intentional deployment or paid provider request. RELEASE HOLD.

Remaining UHI-009I gates, in dependency order:
1. Run isolated regressions, full Python/Node checks and production-equivalent build on the exact candidate; no deployment as a substitute for tests.
2. Execute proposed SQL and QA against an isolated disposable PostgreSQL environment; verify role isolation, atomic wallet/dispatch/response settlement, concurrent claim, lost acknowledgements, revocation and expiry. Do not apply to production.
3. Bind authoritative AI entitlements, exact request export consent, storage consent/revocation and endpoint attestations to server-owned projections; verify no browser-provided authority and no native history leakage.
4. Integrate authenticated runtime with mock transport and DB; verify disabled defaults, cancellation, streaming provisional/final distinction, recovery, no duplicate paid POST, and two-account isolation before any external probe.
5. Complete Web/Mobile/CoPilot shared contract, payment verification and commercial acceptance; obtain explicit bounded external calibration approval before real provider spending. No new paid resources or auto-refill.

All 30 live acceptance items remain pending until evidence is recorded.


### UHI-009I.2 — bounded abandoned-reservation recovery (2026-12-04)

Added proposed SQL expiry sweep using existing company budget lock and cancel_ready_dispatch, maximum 100 expired never-claimed rows per transaction, partial expiry index, service-only execution. Claimed/uncertain requests are excluded even after expiry; no provider calls or automatic retry. SQL QA covers bounded release, replay, wallet/company conservation, role restrictions, and claim rejection. Added trusted explicit Python maintenance adapter, no scheduler or live connection.

Source commits b73c785 (SQL), 0c89a1b (SQL QA), 08aa700 (adapter), ad88a5e (tests). Executed 13 isolated Python 3.13 unittest tests (8 existing, 5 new), all passed with mocked DB connections. Exact local Git blob hashes matched repository: b3fb78d628dd9426f824b29b2bb3d115783cc117 and b65b3650a9b9987224f505935dce18ee5f23789d. No PostgreSQL executable or driver available locally; SQL fixtures, live concurrent transactions, previous orchestrator tests and integrated build remain unexecuted. CI run 47217801257 on 4a70d1a concluded startup_failure; Vercel status reports build-rate-limit. No migration, intentional deployment, paid provider calls, or new resources. RELEASE HOLD.

Next: isolated PostgreSQL and integrated authorization/consent safety, including durable pre-claim and storage revocation gates. No production activation until evidence.


### UHI-009I.3 — durable export permission gate (2026-12-04)

Proposed SQL UHI_009I3_EXPORT_PERMISSION_PROPOSED.sql adds private RLS-protected per-request export permission, exact actor/request/authorization/body and expiry binding, explicit trusted grant, irrevocable per-request tombstone, and atomic claim/revocation ordering via existing company lock. It replaces the existing claim function in the proposed schema, preserving company/wallet holds. Revocation after claim cannot undo an external request or prove zero cost. No raw prompt stored. New SQL QA covers missing consent, cross-actor denial, altered payload/expiry, grant replay, pre-grant and post-grant revocation, expiry, duplicate claim, wallet conservation and role privileges. Earlier SQL QA is staged before this replacement; integrated fixtures need explicit grants. Added Python grant/revoke adapters and four regression cases. Commits 17019df, c6787de, 2489c9a, 87543a3.

Source-level only; no new tests executed in this tranche. Supabase function privilege guidance reviewed; changelog.md unavailable. No migration, live database or provider operation, intentional deployment or paid resource. Trusted consent capture/owner verification and real entitlement source still not wired; storage consent, atomic response persistence guard, runtime integration, PostgreSQL concurrency and complete CI remain pending. A claim committed before revocation may still result in an external request; cannot promise atomicity across HTTP. RELEASE HOLD.

Next: UHI-009I.4 separate durable response-storage permission and revocation gate, then authenticated orchestration and entitlement/payment sources. No browser assertion as authority, no automatic grants or real inference.


### UHI-009I.4 — secure response storage and retention (2026-12-04)

Proposed SQL UHI_009I4_STORAGE_PERMISSION_PROPOSED.sql introduces a separate private storage grant bound to actor, request, authorization digest, conversation, locale, consent revision, finite write deadline and explicit retention deadline. No chosen customer retention duration or automatic consent. Grant/revoke/settlement serialize under the company lock. Receipt-only settlement can succeed without text when consent is missing, expired or revoked; response_unavailable must not be treated as permission to redispatch. Replaced existing private read and public service-only recovery projection to enforce scope and retention. Deletion records an irrevocable tombstone and removes text, preserving financial ledger. Bounded service-only retention purge (1–100) deletes expired text; no scheduler, backup purge, or provider-side deletion. Existing no-grant responses fail closed; fresh isolated QA schema only, no legacy migration planned here. Added trusted Python grant adapter and five regression cases, SQL QA covering grant/revoke/replay/expiry/physical purge/role scope/accounting. Exact scope still depends on authenticated server and conversation-ownership verification. No native memory write. SQL source commits 91337ba, 227e45d, 0554eeb, 4434965, 7a87d63; adapter/test commits b791c8e, 26812ac.

No new Python or SQL tests executed in this tranche; local runtime has Python 3.13 but no psql/postgres executable. Supabase database functions guidance reviewed; changelog.md inaccessible. Runtime must issue storage grant after reservation and before claim, distinguish confirmed receipt-only settlement from uncertain billing, and verify storage revocation before final delivery. Already streamed content and in-flight reads cannot be recalled. Retention policy, backup lifecycle, owner API, authoritative entitlement/consent sources, integrated fixtures and PostgreSQL race/role QA remain gates. No DB change, intentional deployment, external inference or new expense. RELEASE HOLD.

Next UHI-009I.5: authenticated runtime composition and explicit grant sequencing, with receipt-only outcome handling and isolated tests. Continue original commercial acceptance after trusted entitlement sources are integrated.


### UHI-009I.5 — authenticated runtime composition (2026-12-04)

Existing orchestrator now sequences verified approval -> wallet/company reservation -> durable exact export grant -> optional separate storage grant -> revalidated one-time DB claim -> transport -> settlement -> final read gate. Storage write and retention deadlines are explicit and bound into authorization digest. Denied grants or definitive denied claims release only known never-claimed reservations; ambiguous claim acknowledgement stays on reconciliation. A committed receipt-only storage denial returns RESPONSE_STORAGE_UNAVAILABLE with confirmed receipt, no answer and no retry. Final saved response delivery rechecks consent and DB recovery. Existing provisional SSE cannot be recalled. Added default-off internal authenticated_hybrid_runtime composition (VETO_UHI_AUTHENTICATED_RUNTIME_ENABLED) with repeated session owner and strict server projection loaders, fresh policy reissuance and separate storage verifier. No new HTTP route; real loaders, session revocation, payment entitlement and consent capture remain unimplemented. Source commits f260a12, 12c362e, 90bb43a, 30e0673, 26bde0c.

Seven new composition tests actually executed locally and passed with mocked dependencies. Git blob hashes match exact tested files: 22c2c0f23f28a2e3b2ae94340dcd58dff0b8c14a and 2a700dbb3c81a2ccff6b7c6397ad30608f3d8273. Seven additional orchestrator regression cases added and prior fixtures adjusted; orchestrator suite not executed here. SQL, live concurrency, full build and real provider acceptance not executed. No database mutation, deployment, paid provider request or new resource. RELEASE HOLD.

Next UHI-009I.6: authoritative AI entitlement and consent projection source design/adapter, exact server-verified payment lifecycle and identity, no implicit Charts entitlement. Continue integrated local QA before any provider calibration or production activation.


### UHI-009I.6 — verified payment proof and separate AI activation (2026-12-04)

Added read-only default-off server proof loader VETO_UHI_PAYMENT_PROOF_ENABLED on existing consumer Charts billing project. Re-verifies owner, reads exact current membership, source order and matching finished settlement event. Domain projection requires matching owner/plan/payment ID, current individual monthly PLUS/PRO period, fixed current catalog price and finished state; rejects refunded, expired, future, foreign, legacy, annual, Stars, HELIX and Research. Cancel-at-period-end permits current valid proof. This is only a candidate: non-atomic multi-query read cannot authorize a grant; early renewal whose source order starts in the future fails closed pending period resolver. No merchant API call. Separate Python AI activation projection requires explicit server-approved FREE or monthly paid activation plus exact matching paid period/order for PLUS/PRO. No implicit AI grant from Charts or browser, no wallet mutation or new table. Source commits f97d80e, f8972f4, a103c69, 4a28b56, 091b516.

Executed seven isolated Python entitlement tests locally on Python 3.13, all passed; exact Git blob hashes 23bcd9e78545b45deb3c094378e92ed1309f4edf and 6f53a6579e9e5179eafdab187ee8a77ad0f599bc matched. Five Node payment-proof tests added, not executed in this tranche. No live DB/provider/checkout, deployment or new expense. Authoritative AI activation storage, authenticated consent capture, transactional entitlement/grant/refund and renewal period resolution, real runtime loader, full Node/Python/SQL QA remain pending. No commercial activation. RELEASE HOLD.

Next UHI-009I.7: durable AI-specific activation lifecycle and transaction-safe credit issuance/revocation proposal, including renewal and refund safety; no production DB mutation.


### UHI-009I.7 — paid lifecycle, credit issuance and refund safety (2026-12-04)

Proposed SQL UHI_009I7_PAID_LIFECYCLE_PROPOSED.sql adds owner-only approved AI paid terms, immutable-by-service exact order/actor/plan/period/policy/credits, default-off lifecycle config, verified-email check, transaction-serialized monthly lot issuance and replay integrity, overlap/future-term denial, and current paid-term projection. Only PLUS/PRO monthly, no automatic commercial enrollment. Trusted refund handler writes an irreversible order tombstone even before approval exists, revokes the associated lot and excludes revoked lots from balance/reservation. Claim also rejects revoked/expired allocated lots; already-claimed work retains authoritative cost accounting, unused credits released to a revoked lot cannot be spent. No actual payment refund, no customer charge, no raw grant privilege for service role. QA covers default-off, exact identity, scope, replay, overlap, pre/post-claim revocation, post-refund settlement, ledger conservation, late approval and role restrictions. SQL commits a7bce23, cf4a7fc, eca4e18, ebfc082, dc3d797. Python adapter and seven mock regression tests 9067428, cc38f59.

Actually executed all seven new adapter tests on local Python 3.13.5; 7 passed. Verified exact Git blob hashes 27c743a4cd74829f0ac8b08ef67272c58b4b3f61 and 9395f73f1ccb64b58f8362c9f1e175d4b9956f80. PostgreSQL executable unavailable, SQL not executed. Supabase database functions documentation reviewed, changelog.md inaccessible. No production DB changes, intentional deployments, paid requests, new resources or real payments.

Important remaining gaps: owner approval ingestion and actual billing rows must be checked transactionally; the present helper trusts a fresh server proof projection, not a database-verified receipt. Refund callback and term approval event integration, live entitlement loader, paid claim binding to exact current term (rather than merely unrevoked allocated lots), early renewal resolver, free/welcome/purchased credit lifecycle, full concurrency and integration QA remain open. No commercial release. RELEASE HOLD.

Next UHI-009I.8: authoritative payment-to-AI term bridge and reconciliation of early renewal, refund and dispatch authorization against the exact active period. Continue existing Master Plan before enabling real customers.


### UHI-009I.8 — payment-to-intelligence bridge and renewal resolution (2026-12-04)

Current paid order resolution no longer uses the latest membership source pointer as the sole source: bounded read of the current individual monthly PLUS/PRO interval, exact owner/plan/order/event, deny ambiguous current orders and refunded events. Future renewal is not granted early. Added three Node regression cases, not executed. Source commits 39babf1, b0394a4, d6cf999.

Proposed SQL UHI_009I8_BILLING_BRIDGE_PROPOSED.sql adds locked persisted order/membership and verified event checks before paid term activation, and persisted refund confirmation before revocation. Paid reservations bind to current exact order and recheck same order before claim, including refund/expiry and existing consent/wallet checks; no successor term silently substitutes. Lock order company -> order -> membership; never call within billing settlement transaction. Named dollar-quote repair to previous current_paid_term function. SQL commits 268bba6, 247d67e, 371178e, 414ba00 (earlier delimiter repair d98589e did not change blob).

No tests executed this tranche. Local Node v22.16.0 available but exact repository dependency checkout unavailable; no psql executable. SQL uses billing columns observed in existing server source; live schema, event atomicity and lock ordering must be checked in disposable DB with actual billing migrations before release. No verified billing callback invocation, no entitlement loader or Python approval fingerprint binding to exact term yet; no actual payment, credit grant, production database mutation, inference, new resources or intentional deployment. Fixed-price SQL checks are provisional PLUS/PRO only and must stay aligned with approved catalogue. RELEASE HOLD.

Next UHI-009I.9: exact term-bound authorization fingerprint and runtime read projection, followed by isolated integrated QA against actual billing schema, refund/renewal concurrency, and free/welcome/purchased lifecycle. Do not continue commercial activation until the accumulated regression and SQL suites actually run.


### UHI-009I.9 — exact commercial authorization and regression recovery (2026-12-04)

Re-read the actual 009I.8 SQL blob and found serious string-replacement corruption: duplicated SQL fragments, missing regex suffixes and lone dollar-quote delimiters. Reconstructed the bridge from the original 268bba6 source and clean 005B/009I7 functions with literal-safe replacement, then checked one COMMIT and paired function quote delimiters. Repaired additional lone dollar quote delimiters in the 005B expiry and 009I4 retention maintenance functions. These are source repairs, not database validation.

Paid authorization now requires canonical exact PLUS/PRO monthly order ID and approved policy revision. Python entitlement projection requires exact paid period rather than a subinterval; approval fingerprint and revalidation carry order/revision, and the DB adapter invokes authorize_dispatch_bound with explicit identifiers. SQL verifies current exact order/revision before reserving, stores both and rechecks them before claim; old unbound authorization RPC execute privilege revoked for service_role. FREE carries no paid identifiers. No implicit Research/annual/Stars/legacy access. Source commits 02ecc60, 5a2a757, 87a333c, 737fecb, c052beb; adjusted regression fixtures e110db4, 0f83eef, cf892f3, 1839fdb; repairs 278ff83, 9528872.

Actual local Python 3.13.5 isolated regression run: 37/37 passed (8 entitlement projection, 18 dispatch adapter, 11 trusted authorization), all six exact tested source/test blob hashes matched GitHub: bef45ab89c2c648610b42bfc52585720de769e23, 4d38e5c0243b847390c6aa488540d6374a3be94e, 7375cbc40fb6973ccc6e5fa0cb11351c10604e70, 4e52f4abe0418f1d9f122fc6b78a6a1c9a6d811e, 70065fb725e29980184ba61b7435008b3cff24f7, cde0c13e8a666037d2664c1957c17ee56780f1aa. Mocked DB and transport; not full product integration. Updated orchestrator suite not executed this tranche. PostgreSQL unavailable locally; staged SQL tests and actual billing schema/concurrency verification still blocked. Supabase security guidance reviewed; no production mutation, intentional deployment or paid inference.

Next UHI-009I.10: stop adding commercial capabilities until a repeatable isolated integration QA harness is prepared, exact actual billing schema located, all accumulated Python/Node and staged SQL verified; authoritative entitlement read loader, consent capture, free/welcome/packs and renewal/refund reconciliation remain subsequent gates. RELEASE HOLD.


### UHI-009I.10 — staged integration QA and exact-blob regression run (2026-12-04)

Executed 41 local Python 3.13.5 tests: 27 execution orchestrator and 14 hybrid response store, all passed with mocked transport/DB. Verified the five exact Git blobs: orchestrator 9b6d2c3ea5c235bf1e2b096b5c2e2ece0eee2e5f, test 5638d497b13f67eaa861c7cb1947888e72416703, dispatch store 7375cbc40fb6973ccc6e5fa0cb11351c10604e70, response store e8457e80b40f3f3c6294d13c6f1a89e31929c9eb, test 8f952d7a3c0810234145903ab670ab32609946c1. Source/test files reconstructed locally and hashes matched before execution. This is mocked regression, not live integration.

Fixed missing statement terminators on two named-dollar-quoted maintenance functions (8825665, 60a37cb). Added docs/veto-ai/qa/run_isolated_sql.py, synthetic UHI_LOCAL_QA_FIXTURE.sql and UHI_009I8_BILLING_BRIDGE_QA.sql (b709b01, c89b10b, 8535d0b, 5ba429f). Runner requires local PostgreSQL binaries, unprivileged Unix user, creates new temporary cluster with TCP disabled, explicit private Unix socket, no external DSN, stops cluster on exit; nine proposed/QA stage pairs in order. New bridge fixture covers missing order/event, future renewal, exact revision and order, refund before claim, receipt after refund and credit conservation. All 18 staged SQL files read back from GitHub, paired dollar-quote counts and final transaction markers checked; this is a superficial structural check, not syntax or semantic validation. SQL runner not executed: no PostgreSQL binaries in local environment. Synthetic billing schema does not establish compatibility with actual migrations. No live DB, provider call, payment or manual deploy. Node tests and whole-product build not executed.

Next: run staged SQL in genuinely isolated local PostgreSQL, locate actual billing migrations and repeat against their schema, execute Node regressions and concurrency tests, then complete authoritative entitlement/consent loaders and free/welcome/packs lifecycle. Commercial release remains HOLD. No new paid resources.


### UHI-009I.11 — repository billing schema review and payment-proof regression (2026-12-04)

Located and read actual repository billing migrations under supabase/charts-migrations: 20261112172617_vc_charts_one_time_billing_atomic_foundation.sql (c2e009db356669704fdd598de5831a7da3e0131d), 20261112173647_vc_billing_refund_revoke_without_date_constraint_violation.sql (065e85234c0383dc104284a750db9dacb2ef4887), and 20261120133000_vc_billing_independent_paid_periods.sql (653e0fccfbc3f943535f7266b8112f9f14517074). Actual schema has NOWPAYMENTS provider, payload_sha256 and unique(order_id,payload_sha256), and verified settlement locks order -> actor advisory lock -> membership. Individual renewal periods preserve exact PostgreSQL timestamps.

Executed original eight Node tests locally, then extended proof validation for provider and settlement digest, and replaced truncated event-list read with independently bounded finished/refunded existence reads. Updated tests 10/10 passed using Node 22.16.0 --experimental-strip-types; all five exact local Git blobs matched: proof 5d52784558e51563b177b5417bed22c2b06310f8, test 9631e5fea6e75bc6feb2f2bea47b7746b750740f, payment protocol 5b2c1ba1da4cc03d74b237b929d8108a9e002ba5, commerce f4bb941895f1ae161759c4d2f9d9629682abb249, HELIX catalogue 215719cced254cdfba52649eb7fcc5efce18c444. These are pure domain tests with genuine dependencies, not server/database integration. Eight original tests are included in the final ten, not eighteen unique tests.

Updated proposed SQL to check actual provider and event digest, follow billing actor advisory-lock order, and match millisecond transport projection against approved term at millisecond precision while verifying and granting using exact database timestamps. Adjusted synthetic fixture to permit repeated finished events with distinct hashes and added six duplicate event rows plus microsecond boundary scenario. Commits 8af45e9, 01bd52b, 50f05b7, b4799de, 9c1f8b9, e31f4b2. PostgreSQL binaries still absent in local environment; SQL and server reader not executed. No actual billing migrations applied; actual live schema, full dependency migration chain and concurrency remain unverified. Supabase database functions documentation accessible, changelog.md inaccessible.

Additional release blocker: paid-lot allocations in a FREE reservation or a different current paid term must not permit use of refunded-but-not-yet-reconciled paid credits. Need exact lot eligibility at reserve/claim, then actual SQL harness verification. Authoritative runtime loaders, free/welcome/packs, callback reconciliation and full build still outstanding. No live DB writes, deployment, payment, paid inference or new resources. RELEASE HOLD.


### UHI-009I.12 — scoped credit eligibility and revenue protection (2026-12-04)

Added proposed SQL UHI_009I12_CREDIT_ELIGIBILITY_PROPOSED.sql: one eligibility predicate reused in scoped credit reservation and dispatch claim. FREE may allocate only unrevoked unexpired welcome/promotional lots; paid may additionally allocate the exact approved current monthly order/revision lot, after the existing locked billing proof. Orphan monthly lots, another order's monthly lots, unverified purchased/refunded lots are excluded. Old unscoped reserve primitives remain owner-only; new scoped helpers revoke direct service-role access. Existing public.uhi_credit_balance preserves available/held shape and reports a snapshot of eligible credits, requiring current paid term and matching billing order/membership, price, period, currency, verified event and no refund. It is informational, not an authorization, and does not imply FREE can spend a displayed monthly balance. Settlement/cancellation retain accounting history and cannot turn released refunded credits into eligible funds. Conservative interim policy pending owner-approved pack lifecycle, not a final commercial pricing change.

New rollback QA covers mixed lots, foreign owner, wrong revision, orphan/pack/refund exclusion, insufficient FREE reservation atomic rollback, exact paid allocation, refund committed before AI reconciliation, denied claim, safe release, cost conservation and helper privileges. Local isolated SQL harness expanded from nine to ten stages. Commits 6191b1c, a8ee539, 70ac008, 883f6d8. Exact read-back blobs: proposal c1c5fdf68929c5b8e98482484b0d89c8ea122dff, QA e8fa625e81b3d525c7efb9f086c151bed894ca60, harness 0fb3af126cd0f94bdcffd3bce16db5c47d9268fc. Structural check passed paired dollar quote counts, transaction endings and harness entry; not SQL execution.

Actually reran existing 41 Python mocked orchestrator/response-store tests and 10 Node domain payment-proof tests locally: 51/51 passed, exact ten source/test blobs matched prior registry hashes. These regressions do not exercise new SQL. PostgreSQL binaries absent; no isolated database execution or actual billing migration application. No production change, paid calls, new infrastructure or manual deployment. RELEASE HOLD.

Next UHI-009I.13: approved FREE monthly/welcome grant lifecycle and fixed budget-backed issuance, authoritative runtime projection/consent integration, separate purchased pack verification, and execute actual staged SQL/concurrency tests before commercial activation. Do not confuse accumulated source changes or mocked regressions with release readiness.


### UHI-009I.13 — customer activation and fixed subsidy issuance (2026-12-04)

Added default-off owner-approved activation, subsidy configuration and immutable-by-service grant records in UHI_009I13_CUSTOMER_SUBSIDY_PROPOSED.sql. Fixed provisional amounts match existing economy defaults: 50 FREE credits per UTC calendar month (represented by source-scoped promotional lot; FREE request only), 100 Welcome credits once per account for 168 hours (usable by free/paid subject to active approval). Caller cannot supply amount, funding cost, source key or expiry. Verified email and active explicit approval required. Company lock serializes issuance, exact replay does not double grant, old untracked welcome/month sources denied. Cumulative subsidy issuance ceiling and existing welcome allocation checked; this is a conservative non-revolving issuance ceiling, not reserved cash or guaranteed redemption. Actual dispatch still checks global available funding. Revoked/expired approval or disabled subsidy flag prevents new reservation/claim of its lots; existing settlement accounting preserved. Legacy variable-amount welcome RPC revoked from service role. No actual enrollment, anti-abuse data source, automated renewal, provider calls or purchased-pack issuance.

Added staged rollback QA for default-off, identity, exact fixed amounts, replay, budget exhaustion, FREE vs paid, revoke after reservation, safe release, privilege isolation. Isolated PostgreSQL runner now has eleven stages. Source commits 689fa2b, 124d7ac, dd5ff2d, 9e4b543. New trusted Python adapter with independent session/risk callbacks, strict result validation and no automatic retry on ambiguous commit, plus tests 2e294ee, 40f1f5d. Actually executed 9/9 new isolated Python 3.13.5 tests with mocked DB; local Git blob hashes f09f4c0ef34864e39096994f195660e5301b1eff and 7ac1bb8ee03a041482f1aa7994e06176049301b9 matched exact repository files. SQL read-back paired dollar quotes and transaction markers checked, not executed. Proposal a7bd22b98eb47b71dbc54146f3639a3632313564, QA 175cf4ebe0fbde813da199ed21ef0abeda9012e4, runner 4a5a02055ba9f448832f458923b9f16e42e65483. PostgreSQL binaries unavailable. No production mutation, manual deployment, external inference or added infrastructure.

Next UHI-009I.14: verified purchased-credit pack contract with separate payment identity, exact SKU/price/currency, refund/replay protection; authoritative enrollment and consent loaders; SQL execution and actual integration remain release blockers. No customer-facing activation until verified. RELEASE HOLD.


### UHI-009I.14 — purchased-credit receipt contract (2026-12-04)

Separate pack order namespace uhi_pack_<credits>_<uuid>, fixed provisional catalogue 1000/399, 5000/1500, 10000/2900, 25000/6900 (USD cents), strict verified owner, provider, policy revision, exact USD price, cryptocurrency quote and actual paid amount, independently fetched merchant receipt and signed notification assertions. Pure receipt candidate only. Refund may precede local finished/grant, and refunded stored state cannot produce finished proof. Strict state type validation. Source commits 5644bb3, c794d55, b9a7e1e, 1361f0f. Executed 19/19 initial Node tests, then 20/20 final (10 new pack scenarios and 10 existing subscription scenarios, not additive). Local Node v22.16.0 --experimental-strip-types; exact final new file hashes 02737261538f1ad89ca4a5c54f07833259e40cc8 and 2593271a94203c0c66a158120b01007167fe315f matched GitHub; all five existing domain/subscription dependency and test hashes also match prior registry. No real merchant calls.

Added UHI_PURCHASED_CREDITS_SETTLEMENT_CONTRACT_20261204.md (b7b7941), documenting persisted receipt provenance, global payment identity uniqueness across products, irreversible early-refund tombstone, idempotent atomic lot grant and lock order, accounting preservation, mandatory concurrency tests. Deliberately did not introduce another unexecuted SQL layer while 11 staged PostgreSQL QA stages remain blocked. Purchased credits remain ineligible. No checkout, automated credit issuance or refund handling is live. Existing free/welcome Python candidate policy and proposed 009I.13 SQL differ on stacking and expiry; documented as a release blocker, not silently resolved.

Next UHI-009I.15: reconcile subsidy policy to approved master-plan rules and execute local SQL staged QA if PostgreSQL is available; implement authoritative pack persistence/settlement only with actual transaction validation, then enrollment/entitlement/consent loaders and integration. No production change, manual deploy, new infrastructure or paid inference. RELEASE HOLD.


### UHI-009I.15 — commercial subsidy policy synchronization (2026-12-04)

Aligned staged SQL 009I13 with existing Python candidate policy: Welcome 100 credits once, expiry exactly 168 hours after verified email confirmation (not grant time); FREE 50 UTC calendar month credits after trial window; no simultaneous subsidy use with active paid AI term or current Charts paid membership. Conservative implementation choice: exclude active Charts membership even without separate AI activation, to prevent stacking. No implicit entitlement granted. Source key free-monthly:YYYY-MM and promotional kind aligned in Python; mismatched provisional subsidy catalogue overrides fail closed until synchronized policy revision. FREE reserve/claim and issuance acquire the existing billing actor advisory lock under company lock. Updated rollback fixtures separate trial and post-trial owners, reject stacking, check paid transition before claim, budget/replay/expiry and role boundaries. Commits b4a77e0, 922a593, c5e7ff9, dc08551, 62551f2, 2044192.

Actually ran 9/9 Python tests with genuine local copies of the four exact Git blobs: credit_grant_policy 4c6db059a67564bf5e1b2f5a1162b4355c07f946, test 52e322972221bb86d6fa634857264eabaeacba7b, commercial_economy 87e8c10bc3e2c17e077f0f4e61b9bd31ce332d2c and unified_intelligence_policy eea3fa548870fb43790bdd816aec0aac7993c4ba. Python 3.13.5, 6 prior +3 new tests, all passed. PostgreSQL binaries absent; staged SQL, lock ordering and actual concurrency remain unexecuted. No live mutation, checkout, deployment or paid calls. Atomic purchased-credit settlement not implemented this tranche; purchased lots remain blocked. RELEASE HOLD.

Next: prioritize genuinely isolated SQL execution, schema compatibility and concurrency QA; then authoritative pack settlement and authenticated enrollment/consent integration. Do not treat proposed SQL or pure Python tests as production readiness.


### UHI-009I.16 — trusted runtime entitlement reader (2026-12-04)

Added staged service-only uhi_private.read_current_ai_activation(uuid) to the existing 009I13 proposal. It checks the enabled company envelope, persisted current paid activation and locked exact billing proof, or explicit FREE activation and verified identity; denies fallback to FREE when paid proof fails. Uses conservative ceil-start/floor-end millisecond projection. No limited-mode approval inferred. Added FREE activation requirement for generic promotional lots at reserve/claim. Added rollback QA for activation, paid proof, refund, privilege boundaries and promotional bypass. Source commits 34e7da9, 5761e80, f171b5c. Added default-off Python reader with exact owner checks before and after the DB transaction, exact result validation and no retry/fallback on ambiguous transaction, using existing entitlement projection contract (b384543, 1aee695, e7ec092). Executed 10/10 isolated Python reader tests with mocked DB, identity and entitlement projection, matching exact Git blobs 1e11b236b492dbf3a6a134c3d2a020145e6cf3e8 and ea1e69d1dc459e2d65327f1c9b8d69ad8a8495f4. SQL proposal f6e5f334e51dc5077a56a28ff66bfbafd73ba33d, QA 1d4f35b3260fa911621ca0fb1619f694b9d7186e. Local PostgreSQL binaries and package candidate unavailable; SQL tests not executed. Reader not connected to actual authenticated route or consent/endpoint loaders. Purchased-credit settlement remains unimplemented; no activation, payment, deployment, paid provider call or production change. RELEASE HOLD.

Next: obtain isolated PostgreSQL execution without new paid infrastructure, run all stages and real billing schema/concurrency tests; wire trusted reader into authenticated runtime with independently persisted consent and endpoint attestation. Only then implement and accept atomic pack settlement.


### UHI-009I.17 — authenticated commercial runtime composition (2026-12-04)

New commercial_authenticated_runtime.py composes the actual authenticated runtime, dedicated DB entitlement reader, strict entitlement projection and server economy. No caller-provided entitlement/economy loader; independent consent and endpoint readers must provide exact owner/request/body and model/provider/mode/quality/privacy facts. Rechecks identity and all five required runtime switches before and after projection loading; streaming requires its own switch. No fallback on missing/revoked projections. Source commits 3b8ad13, 781985d, 20e967a, 87fe768.

Executed 12/12 local Python composition tests (initial 10/10 then final 12/12, not additive). Actual composition, authenticated runtime, entitlement reader, entitlement projection, economy and mode policy modules used; DB, session, trusted authorization issuer and execution orchestrator are mocks, so this is component integration, not actual provider/DB acceptance. Seven exact Git blobs matched: commercial runtime 100aed9343f599e41a283813550b0126cb13c5d9, test c8670bf5c851dcf299ccaf024bf0ccfb1523b2d0, authenticated runtime 22c2c0f23f28a2e3b2ae94340dcd58dff0b8c14a, reader 1e11b236b492dbf3a6a134c3d2a020145e6cf3e8, projection bef45ab89c2c648610b42bfc52585720de769e23, economy 87e8c10bc3e2c17e077f0f4e61b9bd31ce332d2c, mode policy eea3fa548870fb43790bdd816aec0aac7993c4ba. No PostgreSQL binary found. No route, persistent independent consent capture/read, endpoint attestation loader, live session implementation, purchased-credit settlement or SQL acceptance. Runtime remains disabled by default. No production change, paid request, new infrastructure or manual deployment. RELEASE HOLD.

Next UHI-009I.18: independent persisted consent and endpoint attestation contracts; ensure exact revocation checks and then real isolated SQL acceptance before live runtime wiring. Preserve full Master Plan and outstanding commercial gates.


### UHI-009I.18 — persisted consent and endpoint admission (2026-12-04)

Proposed isolated SQL stage UHI_009I18_REQUEST_ADMISSION_PROPOSED.sql adds owner-provisioned endpoint evidence revisions, pre-dispatch exact actor/request/body/cap consent, five-minute expiry, revocation tombstones and owner-only endpoint revocation. Existing scoped authorize/claim functions require matching live consent and endpoint revision under company lock. No raw prompts or merchant credentials persisted. Endpoint revisions are operationally immutable except revocation; trusted capture service must independently establish explicit user consent and approved endpoint, and owner evidence provisioning is still missing. No actual models certified. Python runtime_admission_reader verifies exact identity before/after DB read, binding, provider, price, output cap and deadlines; persisted_commercial_run composes this reader with existing commercial runtime, default off. The older callback path remains internal and must not be exposed publicly. No public capture/revoke route or session implementation. Commits b15737c, de5aa8d, e474517, 88b76d3, 840f232, 723ffd0, 47694ba.

Actually ran 8/8 isolated Python 3.13.5 reader tests (mock DB, session, Dispatch and projection constructors; real mode policy); local exact Git blobs matched reader 552d5c53c65dc05e2d8d0cb49221d059ee327806, tests 8e8bc891547b690cea38830d0960c07c2b5e657b and mode policy eea3fa548870fb43790bdd816aec0aac7993c4ba. New composed entry point not executed in these tests. Proposed SQL 795f55e9177e2ed5658f7e3f3ae0f0ef9a3802c8 and rollback QA 5b604f54ca5a9344bc81d96da62e3af77b204e32 read back, paired quote counts and transaction endings checked only; staged runner expanded to twelve stages (6794c410b7a3321546d781e86a0914dd146a0018). PostgreSQL binaries unavailable; no SQL execution, real concurrency or live consent/attestation acceptance. No deployment, paid requests or production DB change. Purchased pack persistence and atomic settlement remain incomplete. RELEASE HOLD.

Next UHI-009I.19: prioritize actually executing staged SQL in an isolated environment and fixing failures, full genuine Python runtime integration, trusted consent capture/revoke and owner evidence provisioning. Do not expose runtime or activate payment until all acceptance gates pass.


### UHI-009I.19 — persisted runtime integration regression and acceptance evidence (2026-12-04)

Fixed a concrete composition weakness: persisted_commercial_run previously read consent and endpoint separately, potentially combining distinct snapshots. A shared internal runtime now takes one joined admission pair per fresh projection; checks the persisted-admission kill switch before and after loading. The old callback seam remains internal. Commits 1d008ba, 614cdf9. Four new tests execute actual persisted reader, entitlement reader, projection, economy, mode policy and runtime composition, with DB, session, authorization issuer and execution mocked. Final local composition suite 16/16, including existing 12 scenarios. Exact changed blobs 7272726a5a56747746ef16f358a488e71df3cd07 and c5580d0473407959794dfe19242121bffe00a3b4.

Reran all locally available selected suites: 41 orchestrator/response storage, 9 subsidy adapter, 9 credit policy, 10 entitlement reader, 8 admission reader, 16 commercial runtime = 93 Python tests; 10 subscription proof and 10 pack proof = 20 Node tests. Total 113/113, not 113 end-to-end tests. Compared all 26 distinct local source/test blob hashes against the Git tree at 614cdf9296e084c9aa4ce610d70c2be1fae3e39a: zero mismatches. No provider requests. Other suites, complete repository build and actual transactional execution are not covered.

Acceptance blocker: local PostgreSQL binaries and package candidates absent; npm registry DNS unavailable. Existing PR workflow for 264f45035fba0a818a20c1af989e985bf46dd9b8 (run 47324320774) concluded startup_failure with zero jobs. No new workflow, paid resource, production mutation, deployment, provider call or purchase initiated. Twelve staged SQL pairs remain unexecuted. Do not keep adding unverified SQL: next gate is actual isolated PostgreSQL execution and CI recovery, then complete trusted session/consent capture, evidence provisioning, atomic pack settlement and live integration under explicit authorization. RELEASE HOLD.


### UHI-009I.20 — native PostgreSQL CI acceptance gate and blocker diagnosis (2026-12-04)

Updated existing .github/workflows/veto-genesis-integration.yml (commit f2a80c0, blob a190db680b1e4a788d5898fcadd08aea12e199df), extending path filters to UHI SQL and QA harness and adding a mandatory isolated PostgreSQL acceptance step in the existing contracts job before dependency installation. Uses only preinstalled native server binaries and the 12-stage local harness, no remote database, new service or secrets; explicitly fails if binaries absent. Exact workflow copied locally and Git blob matched. YAML BaseLoader parse, read-only permissions/path assertions, bash -n and actual missing-binary branch (exit 1, explicit blocking diagnostic) passed. No SQL execution. Local pg_config points at /usr/lib/postgresql/17/bin, absent; no postgres executable/pgserver wheel or installed pgserver/pglite/psycopg/pglast. Attempt to download existing pinned pgserver==0.1.4 with no dependencies and no retry returned no matching distribution; no package installed.

GitHub Actions run 47325634995 on cb91531 reported path BuildFailed, display title Unknown event, startup_failure and zero jobs. New workflow commit f2a80c0 also reports startup_failure (run 47326255295). Exact startup cause not exposed. Combined commit status independently reports Vercel – veto-charts-v28-isolated-qa failure with target upgradeToPro=build-rate-limit; this is not proof that Vercel caused Actions failure. No manual rerun, paid upgrade, new infrastructure, production mutation, provider call or manual deployment. Existing automatic CI integrations may react to branch commits. Previous 113/113 local regressions remain recorded evidence, not rerun in this tranche. SQL acceptance and actual commercial release remain HOLD. Next: recover existing Actions execution/runner access or obtain genuinely isolated local PostgreSQL binaries, then execute 12 stages and correct actual failures; do not keep expanding unexecuted SQL or claim the CI blocker fixed.


### UHI-009I.21 — genuine Python runtime chain regression (2026-12-04)

Confirmed local native PostgreSQL remains unavailable (no postgres/psql executable, no /usr/lib/postgresql server directory, no local pgserver/PGlite binaries); latest baseline Actions run 47326441611 remains startup_failure. No new SQL, services, manual deployments or paid requests.

New tests/test_persisted_runtime_chain.py in services/veto_research (commit c63b67b888032cb601b311250fa540d720a76336, blob c28b7985ad1bbd75b8697b78b24fbb35b2fa3589) executed locally against the actual persisted commercial runtime, authenticated runtime, entitlement/admission readers, entitlement projection, real authorization issuer, real execution orchestrator, dispatch store, catalog, non-stream transport, reconciliation/streaming modules, economy and mode policy. Session verification, SQL execution/results and HTTP client are fakes; no network or live DB. Eight of eight passed: exact request and receipt cost (500 inference micro-USD + 50 allocated fee = 550, one credit), native coverage denial, changed text denial, FREE limited-mode denial, definitive claim denial and cancel, replay denial, provider mismatch uncertain, over-cap reconciliation. All 14 imported source files and test Git blob hashes verified against tree at c63b67b. This is genuine Python component integration with mocked external boundaries, not real transactional or merchant acceptance. Streaming execution and persistence of answer not exercised here. Prior 113 selected tests not rerun during this tranche. Next gate: obtain real isolated PostgreSQL/working CI, run 12 stages, fix actual failures; then trusted session/consent capture, model evidence, pack persistence and full release acceptance. RELEASE HOLD.


### UHI-009I.22 — streaming, response recovery and confirmed-cost reliability (2026-12-04)

Extended genuine Python runtime chain suite by 11 cases: actual SSE decoding split at every byte (including Russian UTF-8/CRLF), generation binding, exactly one recorded settlement, storage grant and response recovery, storage revocation during streaming, storage RPC denial with confirmed accounting, missing recovery, cancellation before/after claim, truncated stream, failed generation binding, incomplete answer settlement and unstoreable text. Initial 18/18 passed; then reproduced a genuine regression: NUL in a complete answer caused storage adapter validation to fail before confirmed receipt accounting, resulting in RECONCILIATION_REQUIRED. Fixed execution_orchestrator.py by matching storage answer constraints before attempting the storage write. Invalid text now uses accounting-only settlement and RESPONSE_STORAGE_UNAVAILABLE with confirmed receipt, without attempting a second settlement after an ambiguous DB write. Provisional stream deltas are not retroactively retractable. Commits f5c6b86, dc2eaf4, 1046ddd. Final actual local execution 19/19 genuine Python chain tests plus 41/41 prior orchestrator/response-store regression tests with updated source = 60/60 (not cumulative with earlier runs). Python modules genuine; session, SQL and HTTP boundaries remain mocks; no real DB/provider. All 18 distinct source/test hashes verified against exact Git tree 1046ddd21f157c03c3f1dc6d0b9f0f11fe2ac7d5. Changed orchestrator blob 82bbe7c30274dc7ec319eaf54cf8ce53f36cf5fa, chain tests 0cf34027d0fc16b5a1e32b2c5091445daf91f2a0. Latest Actions run 47328071273 startup_failure; PostgreSQL still unavailable. No SQL, live DB, paid inference, new service or manual deployment. Release HOLD. Next: test delivery identity revocation and lost transaction acknowledgement through genuine runtime; SQL acceptance remains critical, no additional unexecuted SQL layers.


### UHI-009I.23 — session delivery guard and ambiguous transaction reliability (2026-12-04)

Added seven genuine Python runtime-chain regressions. Baseline reproduced three failures: streaming deltas continued after session revocation; non-stream final response escaped after session loss; transient session-verifier exception failed to latch delivery denial. Four ambiguous-commit scenarios (reserve, claim, settlement, cancellation) already passed without repeated mutation or inference. Fixed authenticated_hybrid_runtime.py: failed identity verification latches denial within the runtime delivery boundary; checks owner before each emitted event and after run returns; storage verification rechecks owner; returns SESSION_REVOKED without answer, receipt or generation ID after observed loss. Already dispatched bounded work can finish internal accounting; previously emitted data cannot be recalled. This does not provide atomic session revocation at an external HTTP/UI delivery boundary. Commits 0a2707f, 666205f. Actual local final execution 26/26 genuine chain tests + 16/16 commercial composition tests + 41/41 orchestrator/response-store tests = 83/83. Exact 19 distinct source/test blob hashes matched tree 666205f5670b2577f40878fc50b0291c68452566. Changed runtime blob a3721ae4da082d235cee78ebd13bb433922ee26a; test blob 32eb1c65923aef202c9071812940b2a67a36f3e0. Session, SQL, HTTP are fakes; no real Supabase or provider execution. Actions run 47328975414 still startup_failure; native PostgreSQL unavailable. No new SQL, services, manual deployment, paid requests or production mutation. RELEASE HOLD. Next: genuine PostgreSQL and authenticated HTTP delivery acceptance, trusted session and consent capture, model evidence provisioning, purchased-credit settlement; preserve all outstanding UHI gates.
