# VETO Native Intelligence Completion Registry

Audit date 2026-12-02. This is the AI-NATIVE-001 recovery baseline for the existing VETO product. Status applies to the scope named in each row. Code inspection, mocked tests, QA receipts and production acceptance are recorded separately.

## Baseline and release lineage

| Component | Source commit | Runtime / evidence | Acceptance |
| --- | --- | --- | --- |
| Public frontend | `b83b375948e61f5ac72742968c36c09b46b4d39d` | Render `dep-dc7v8k95efls739rnod0` LIVE. Production and unified integration branch heads match. | PRODUCTION LIVE for this revision only |
| Public frontend rollback baseline | `6c9e3d3665e25968b3d7259a1e8e38e7c5195022` | Render `dep-dc75f3u8bjmc73f4velg` deactivated after promotion. | Previous LIVE revision |
| Restricted Private API | `414392671f9e2f5e9b62cbc8f0d74fc7c2987c22` | Render `dep-dc76fbtg1s2s73aljoig` LIVE. | Runtime stamp verified, parity partial |
| Research Worker | `afeb0219214bc839104d109578fba94e0820f70d` | Render `dep-dc6sp00m7kps73amb6fg` LIVE. | Runtime stamp verified, parity partial |
| Mobile PWA preview | `c40f1ae4a5e517183a9e22e25d8171c7f573c686` | Render `dep-dc7tlkl9el5s7397749g` LIVE. | Preview only |
| Unified Python QA | `b83b375948e61f5ac72742968c36c09b46b4d39d` | Render `dep-dc7v2ge8bjmc73cvgd80`. Logs confirm `UNIFIED_OFFLINE_GATE_PASS`. | VERIFIED offline |
| Unified Node QA | `b83b375948e61f5ac72742968c36c09b46b4d39d` | Render `dep-dc7v2feq1p3s73epkd3g` build failed with `V132 Charts Auth URL missing from the build environment` after Vite bundle output. CoPilot and Mobile stages were not reached. | BLOCKED at baseline |
| GitHub Actions | `b83b375948e61f5ac72742968c36c09b46b4d39d` | Four PR-triggered runs report `startup_failure`, including 46862614108. | NOT RUN |
| Default branch | `5b2351317f6ea7721cfd55e0d6f90cdc26f3ac05` | Separate history. Candidate is based on the verified production lineage. | Source only |

Relevant PRs and source lineage:

| PR | Head | Relationship |
| --- | --- | --- |
| #982 AI V2 | `1087e9475b239b0dcc9472f0236b916c3fa008ea` | Merged through V2/release integration. Offline receipts, ordinary-user acceptance pending. |
| #984 CoPilot | `8fd9ff33c6e6b806fe3ed12fba5dbb392c2acea5` | Open PR, exact head ancestor of production. COP-007 has synthetic fixtures and needs actual browser, real API, two-account, performance and physical-device acceptance. |
| #986 V3 Phase A | `dd9d0ab1c7e714339e86dea50a127ea8b119c145` | Nested receipt links. Verify transferred behavior through the current dialogue and evidence tests. |
| #987 V3 | `b610e7ceb66f856b9409e318a0c545c4bda65121` | Open V3 development branch. Final sync #993 brings deltas to unified. |
| #988 Mobile CORS | `c8150b65773689efa42dc943cbc9642a19ff4289` | Merged. Exact preview origin, bearer-only scope and default-off flag in source. Live settings and two-user acceptance pending. |
| #989 Unified | `b83b375948e61f5ac72742968c36c09b46b4d39d` | Merged into production candidate. Render confirms separately deployed frontend. |
| #990 AI on Mobile | `c40f1ae4a5e517183a9e22e25d8171c7f573c686` | Merged into Mobile preview branch. Scoped research receipt projection. |
| #991 LABS | `339bcca72d5661d66a2d4e82f7e5516b4480d076` | Open LABS foundation, founder-only. |
| #992 Mobile Recovery | `0ae781f8b87238642066d22642a31872ce57b3c1` | Open on the separate Mobile branch. Preview uses #990 revision. |
| #993 Final Sync | `3e062ff02ce90020773c3e8212a0f9f5c6044f98` | Merged into unified at `5f9ffdce63f7928bf88ed43caa1bcb1ebcb8ead1`. |
| #995 Global QRE | `89553f5507631d3fbf6aa7d99d6975d317c6b632` | Open sibling on current production lineage. Shared Charts work tracked separately. |

## Runtime boundaries and source coverage

Public HTTP smoke on 2026-12-02 returned 200 for https://vetointelligence.com/veto-ai with the public AI marker. The Render origin returned 401 JSON for unauthenticated `/api/veto-synapse?access=1`. Authenticated dialogue remains NOT RUN.

- V2 workstreams from #981/#982 include evidence overview, readable answers, current-turn routing, reasoning, contextual dialogue, verified candle inspection and memory presentation. Gateway, dialogue and admission logic exist in `src/routes/api.veto-synapse.ts`, `src/domain/veto-synapse-request.ts`, `src/components/ai/veto-ai-dialogue.tsx` and the Python research service.
- Public V2 dialogue is admitted by actor, enabled scope and strictly validated actions. The deployed Private API `contextual_agent.py` and `dialogue.py` blobs are identical to the frontend baseline's corresponding Python files (`d8038f4aef06660a78858a5dcb6395185cb77419` and `0edb41cfc23bfa1742afd4d94d7baec9deb75a1e`). This proves those two files match. HTTP, configuration, dependency and database compatibility still require live receipts.
- Worker `continuous_market.py` differs from the unified SHA (`c992a056c84236e4f0291431eb855bce613381f1` deployed vs. `3ed027d9b3f59881d30fe44fb56ff1afd0b6cc46` candidate). Validate Sentinel/CoPilot publication with explicit worker scope before promotion. Model gateway file exists in the unified source and is absent at the two deployed restricted source revisions checked.
- The V2 public pilot contract supports BTC/ETH/SOL scoped research. Additional V3 Equity/ETF/Commodity/FX/Portfolio/World adapters retain their source-specific limitations. SEC and official EYE V3 endpoints are operator-gated and require trusted rights review. See [V3 data rights](V3_DATA_RIGHTS_20261201.md) for each source. Scope of production collection and commercial use remains pending.
- The earlier direct RLS receipt records two synthetic actors at `5e5c182b` with rollback. A separate hosted dialogue script also uses synthetic actors. Ordinary VETO ID A/B sessions on the current public UI, storage, plan lifecycle and client switching require distinct evidence.
- `src/routes/mcp.ts` and `src/domain/veto-public-mcp.ts` are the existing MCP endpoint and catalogue. 12 tools were found. Protocol tests exercise public and preview contracts through deterministic inputs. Runtime endpoint publication and a unified financial tool passport are separate acceptance items.
- Commercial scope remains as recorded in [V3 Commercial Readiness](V3_COMMERCIAL_READINESS_20261202.md). Real PRO lifecycle, quotas, expiry and revocation need end-to-end receipts before commercial activation.
- LABS handoff is source-only. [Pinned handoff](v3-labs-handoff.json) records modules, tests and source hashes. Fiscal/market rights, archive integration, proprietary benchmarks and scientific validation remain open. Earlier ADV/GENESIS/Synapse references are source lineage, not evidence of production training.

## Native and hybrid release gates

| Readiness | Status | Evidence needed |
| --- | --- | --- |
| Mandatory Native scope | BLOCKED | Full aligned runtime, ordinary-user dialogue and actor isolation, verified financial calculations and sources, multi-turn research, claims and memory, cancellation, commercial gates, independent benchmark. |
| Optional experience scope | PARTIAL | Voice and rich file support require platform-specific evidence. Physical device, motion, accessibility and UI gates apply to released claims. |
| LABS research scope | RESEARCH ONLY | Independent holdout, source rights, model cards, evidence provenance and repeatability. |
| Hybrid-dependent scope | BLOCKED | Explicit later activation, export policy, provider restrictions, structured proposals and validation under the Native gate. |
| Model Gateway | PARTIAL | Source-only, Native-first plan and external provider restrictions. Adapter runtime, quotas, cancellation and data export must pass their own gates. |
| Proprietary model foundation | RESEARCH ONLY | Confirm rights and dataset lineage. Independent evaluation and governed release pending. |

Internal V3 development receipt reports 81 synthetic scenarios, 162 Native calls, 18 Python tests and zero external calls on its source set. No independent holdout or competitor evaluation was recorded. Initial independent 50-task gate, 500-task extended set and quality/performance metrics each require their own measured receipts.

Recovery change introduces an explicit offline Charts build lane in the existing unified runner. It compiles the same bundle and runs the existing test/SSR stages before CoPilot and Mobile. It records V132 live Auth preflight as NOT RUN. The existing production script still executes its candidate policy check and V132 live probe. This offline result cannot replace either live authentication or production release acceptance.

Targeted local verification on 46 Git-blob-matched files, Node v24.22.3: 93 tests passed. Scope includes V2 dialogue/history/evidence, CoPilot context and approvals, request admission, Mobile CORS, scoped rights, Financial Router and Context, Claim Verification, Belief Revision and MCP protocol. This is focused verification on the pinned source set, not a full local checkout. Previous chat handoff is available in excerpts, and a complete historical transcript was not recovered.

## AI-NATIVE-001 through AI-NATIVE-080

| ID | Work item | Status | Evidence and remaining work |
| --- | --- | --- | --- |
| AI-NATIVE-001 | Previous development recovery | PARTIAL | PR, Render and source inventory below. Full prior-chat transcript and exact user acceptance are missing. |
| AI-NATIVE-002 | V2 and V3 remaining tasks | PARTIAL | V2 and V3 code lineage verified. Public route, research coverage and rights gaps remain. |
| AI-NATIVE-003 | Runtime reconciliation | PARTIAL | Contextual agent and dialogue blobs match deployed API. Worker publication and model gateway differ. |
| AI-NATIVE-004 | Security baseline | PARTIAL | Public admission, origin, roles and historical QA database receipts. Real A/B VETO ID sessions pending. |
| AI-NATIVE-005 | Native Completion Registry | IMPLEMENTED | This source and runtime inventory. Update from new exact-SHA receipts. |
| AI-NATIVE-006 | Financial language understanding | PARTIAL | Bounded current-turn recognition and tests. Held-out RU/EN intent, clarification and entity tests pending. |
| AI-NATIVE-007 | Entity intelligence | PARTIAL | Global Instrument Registry and existing research mappings. Cross-class ambiguity and venue coverage pending. |
| AI-NATIVE-008 | Universal context | PARTIAL | Financial-context and chart-reference projections. End-to-end context, availability and replay pending. |
| AI-NATIVE-009 | Intelligence Router | PARTIAL | Financial task planning and budget prototypes. Public dialogue execution of composed routes pending. |
| AI-NATIVE-010 | Financial Tool Registry | PARTIAL | Public MCP catalogue and research adapters. Shared execution contracts, permissions and complete passports pending. |
| AI-NATIVE-011 | Research Orchestrator | PARTIAL | Bounded contextual research and jobs. Shared dependencies, checkpoint, cancellation and real progress pending. |
| AI-NATIVE-012 | Financial knowledge | PARTIAL | Versioned knowledge projection and LABS sources. Full methodology and provenance coverage pending. |
| AI-NATIVE-013 | Knowledge retrieval | PARTIAL | Existing memory and knowledge projections. Query and permissions acceptance pending. |
| AI-NATIVE-014 | Financial World Model | PARTIAL | Point-in-time public projections. Verified relationships and runtime access limited. |
| AI-NATIVE-015 | Mathematical intelligence | PARTIAL | Existing risk, portfolio and valuation calculators. Independent oracle tests and complete calculation receipts pending. |
| AI-NATIVE-016 | Crypto Intelligence | PARTIAL | Authenticated BTC/ETH/SOL pilot source contract, Binance.US Spot 1h receipts. Live user and larger coverage pending. |
| AI-NATIVE-017 | Equity Intelligence | PARTIAL | SEC-backed Invest and V3 official issuer projections. Public unified dialogue and source review pending. |
| AI-NATIVE-018 | Valuation Intelligence | PARTIAL | Invest valuation and V3 scenario projection. Authorized dialogue and DCF acceptance pending. |
| AI-NATIVE-019 | ETF and index intelligence | PARTIAL | V3 holdings and instrument projections. Rights and public research routes pending. |
| AI-NATIVE-020 | Forex and fixed income | PARTIAL | ECB reference and Treasury slope projections. Point-in-time source review and dialogue pending. |
| AI-NATIVE-021 | Commodity intelligence | PARTIAL | Official energy reference projection. Additional coverage and rights pending. |
| AI-NATIVE-022 | Portfolio Intelligence | PARTIAL | Owner-scoped Portfolio and local evidence projections. Actual dialogue RLS and public access pending. |
| AI-NATIVE-023 | Macro Intelligence | PARTIAL | EYE and gated official publication projection. Runtime approval and real-user integration pending. |
| AI-NATIVE-024 | Cross-market intelligence | PARTIAL | Existing bounded research and V3 relationship projection. Aligned multi-asset user execution pending. |
| AI-NATIVE-025 | Financial reasoning | PARTIAL | Native contextual reasoning and evidence projection. Broader exact-claim evaluation pending. |
| AI-NATIVE-026 | Challenge | PARTIAL | Native challenge and hypothesis source. Real-user and independent financial evaluation pending. |
| AI-NATIVE-027 | Claim verification | PARTIAL | Deterministic numeric verification at source. End-to-end lineage and output quality pending. |
| AI-NATIVE-028 | Self-critique | PARTIAL | Known evidence and claim filters. Unified evaluation before conclusion pending. |
| AI-NATIVE-029 | Uncertainty | PARTIAL | Descriptive sufficiency. Calibrated forecasts and independent abstention evaluation pending. |
| AI-NATIVE-030 | Financial Memory | PARTIAL | Conversation storage, checkpoint and owner-scoped memory. Live lifecycle, consent and deletion verification pending. |
| AI-NATIVE-031 | Multi-turn intelligence | PARTIAL | Previous and current turn envelope. Topic/entity corrections and real persistence pending. |
| AI-NATIVE-032 | Living Analysis | PARTIAL | Hypothesis and observation history source. Versioned, consent-bound research revision acceptance pending. |
| AI-NATIVE-033 | Belief revision | PARTIAL | Fixed-proposition comparison tested. Research-level revision and actual version history pending. |
| AI-NATIVE-034 | Blind Spot | PARTIAL | CoPilot implementation. Hosted integration verification pending. |
| AI-NATIVE-035 | Time Machine | PARTIAL | CoPilot Historical and Genesis replay source. Point-in-time coverage and vintage availability pending. |
| AI-NATIVE-036 | Research Council | PARTIAL | Existing analytical contracts. Shared Native methods with validated independence pending. |
| AI-NATIVE-037 | Deep Research | PARTIAL | Existing research tools and jobs. Durable progress, cancellation, resume, export and entitlements pending. |
| AI-NATIVE-038 | Observer | PARTIAL | Existing Sentinel and continuous worker. Current runtime and consent-bound lifecycle need verification. |
| AI-NATIVE-039 | Hypothesis Watch | PARTIAL | CoPilot watch intent and handoff source. Durable authorization and notification acceptance pending. |
| AI-NATIVE-040 | Personal Financial Intelligence | RESEARCH ONLY | Source-specific concepts require governed sufficient observations and consent. |
| AI-NATIVE-041 | CoPilot | PARTIAL | PR #984 source is already in runtime lineage. COP-007 acceptance pending. |
| AI-NATIVE-042 | Point & Ask | PARTIAL | Chart context and action approval source. Exact object, context mode and gesture acceptance pending. |
| AI-NATIVE-043 | Typed AI actions | PARTIAL | Proposal and approval contracts. Authorized rendering and action application pending. |
| AI-NATIVE-044 | Voice input | NOT RUN | Permission, RU/EN, transcript editing and processing location require implementation review and device acceptance. |
| AI-NATIVE-045 | Text-to-speech | NOT RUN | Supported platform behavior and fallback unverified. |
| AI-NATIVE-046 | Voice dialogue | NOT RUN | Continuity, interruption, and platform acceptance outstanding. |
| AI-NATIVE-047 | Voice commands | NOT RUN | Typed voice intent and action authorization outstanding. |
| AI-NATIVE-048 | Voice privacy | NOT RUN | Audio handling and provider isolation unverified. |
| AI-NATIVE-049 | Financial documents | NOT RUN | Required file parsing, limits, owner scope and retention unverified. |
| AI-NATIVE-050 | Screenshot intelligence | RESEARCH ONLY | No accepted system to parse chart screenshots into verified evidence. |
| AI-NATIVE-051 | Source intelligence | PARTIAL | Official sources, origin and data-rights handling in scoped paths. User URL acquisition unverified. |
| AI-NATIVE-052 | Native response composer | PARTIAL | Structured contextual answers and localized presentation. Unified result contract outstanding. |
| AI-NATIVE-053 | Premium AI workspace | PARTIAL | Existing V2 dialogue CSS and composition. Final UX and accessibility acceptance pending. |
| AI-NATIVE-054 | AI Home | PARTIAL | Existing dedicated public dialogue and original identity. Final accepted home across clients pending. |
| AI-NATIVE-055 | Intelligence modes | PARTIAL | Existing research modes. Final compact menu and actual feature admission pending. |
| AI-NATIVE-056 | Composer | PARTIAL | Text input and context scope. Voice, attachments and keyboard device acceptance pending. |
| AI-NATIVE-057 | Signature Intelligence Core | PARTIAL | Existing signature components on Mobile. Verified execution events and voice states pending. |
| AI-NATIVE-058 | Interactive response renderer | PARTIAL | Existing finance visuals and candle inspector. Full typed set and data sufficiency tests pending. |
| AI-NATIVE-059 | Evidence Reveal | PARTIAL | Nested links and source projection. Full claim-to-receipt click path and app parity pending. |
| AI-NATIVE-060 | Research Passport | PARTIAL | Existing Genesis evidence and CoPilot research contracts. Full user report and version replay pending. |
| AI-NATIVE-061 | Conversation management | PARTIAL | List, read, ask and delete with bounded limits. Archive, rename, search and temporary acceptance pending. |
| AI-NATIVE-062 | Universal device experience | PARTIAL | Public web and PWA deployed separately. Tablet, Fold and keyboard state pending. |
| AI-NATIVE-063 | Motion | PARTIAL | Existing Workspace transitions. Event-driven and reduced-motion acceptance pending. |
| AI-NATIVE-064 | Accessibility and localization | PARTIAL | RU/EN fixtures and theme source. Physical devices and WCAG 2.2 AA acceptance pending. |
| AI-NATIVE-065 | Secure Model Gateway | PARTIAL | Source-only plans for Native and external targets. Deployment absence and no provider call in synthetic benchmark. |
| AI-NATIVE-066 | Hybrid contract | PARTIAL | Gateway explanation-only and export constraints in source. Future adapter, budget and output verification gates pending. |
| AI-NATIVE-067 | MCP recovery | PARTIAL | 12 tools in existing catalogue. Native protocol tests locally; endpoint and commercial evidence access pending. |
| AI-NATIVE-068 | LABS handoff | PARTIAL | Existing source-only pinned registry links. Archive, rights and governance pending. |
| AI-NATIVE-069 | Proprietary model foundation | RESEARCH ONLY | GENESIS diagnostics and model registry. Data rights, dataset lineage and held-out baseline pending. |
| AI-NATIVE-070 | Controlled learning | RESEARCH ONLY | Existing research archive and correction concepts. Governed promotion and failure autopsy pending. |
| AI-NATIVE-071 | Native benchmark | PARTIAL | 81 visible synthetic tasks. Independent 50-task initial gate remains NOT RUN. |
| AI-NATIVE-072 | Performance | PARTIAL | Development receipt. Production latency, concurrency and voice measurements NOT RUN. |
| AI-NATIVE-073 | Data rights | BLOCKED | Scoped approval required before new official EYE/SEC commercial use. Other source rights need review. |
| AI-NATIVE-074 | Security | BLOCKED | Two live ordinary users, session expiry, RLS and cross-client admission acceptance missing. |
| AI-NATIVE-075 | Commercial entitlements | PARTIAL | Existing tiers and scoped capability check. No accepted paid AI access or lifecycle receipt. |
| AI-NATIVE-076 | Browser and device acceptance | NOT RUN | Current Node candidate stopped before CoPilot and Mobile matrices. Physical devices need receipts. |
| AI-NATIVE-077 | Unified integration | PARTIAL | Public web and Python QA at the same SHA; live API, worker and Mobile differ. |
| AI-NATIVE-078 | Native production release | BLOCKED | Existing deployment verified, final Native release gates not yet passed. |
| AI-NATIVE-079 | Post-deployment verification | NOT RUN | Run on an accepted final rollout and retain per-service rollback SHA. |
| AI-NATIVE-080 | Hybrid readiness report | BLOCKED | Mandatory Native, rights and security conditions remain open. |

## Acceptance matrix from the master plan

PARTIAL means related source or offline evidence exists. No row is marked VERIFIED without the required end-to-end receipt.

| # | Scenario | Status |
| --- | --- | --- |
| 1 | New user signup | NOT RUN |
| 2 | Start dialogue | NOT RUN |
| 3 | Understand a financial request | PARTIAL |
| 4 | Resolve asset | PARTIAL |
| 5 | Select tool | PARTIAL |
| 6 | Retrieve actual source | NOT RUN |
| 7 | Perform calculation | PARTIAL |
| 8 | Compose result | PARTIAL |
| 9 | Render evidence | PARTIAL |
| 10 | Follow-up | PARTIAL |
| 11 | Preserve context | PARTIAL |
| 12 | Switch topic | PARTIAL |
| 13 | Avoid context crossover | PARTIAL |
| 14 | Asset comparison | PARTIAL |
| 15 | Company research | PARTIAL |
| 16 | DCF | PARTIAL |
| 17 | Portfolio risk | PARTIAL |
| 18 | Macro research | PARTIAL |
| 19 | Chart context | PARTIAL |
| 20 | Point & Ask | PARTIAL |
| 21 | Deep Research | NOT RUN |
| 22 | Challenge | PARTIAL |
| 23 | Claim verification | PARTIAL |
| 24 | Missing data | PARTIAL |
| 25 | Incorrect symbol | PARTIAL |
| 26 | Stale source | PARTIAL |
| 27 | Contradicting evidence | PARTIAL |
| 28 | Financial Memory | PARTIAL |
| 29 | Save research | NOT RUN |
| 30 | Continue research | NOT RUN |
| 31 | Delete conversation | PARTIAL |
| 32 | Temporary conversation | NOT RUN |
| 33 | Observer proposal | PARTIAL |
| 34 | Observer start and stop | NOT RUN |
| 35 | Voice input | NOT RUN |
| 36 | Text-to-speech | NOT RUN |
| 37 | Voice command | NOT RUN |
| 38 | Voice cancellation | NOT RUN |
| 39 | Microphone denied | NOT RUN |
| 40 | Unsupported voice fallback | NOT RUN |
| 41 | CSV analysis | NOT RUN |
| 42 | Structured file analysis | NOT RUN |
| 43 | Malicious input handling | PARTIAL |
| 44 | Unauthorized tool denied | PARTIAL |
| 45 | Two-account isolation | PARTIAL |
| 46 | Session expiration | NOT RUN |
| 47 | Entitlement expiration | NOT RUN |
| 48 | Rate limit | PARTIAL |
| 49 | Research cancellation | NOT RUN |
| 50 | Source failure | PARTIAL |
| 51 | Native fallback | PARTIAL |
| 52 | External provider disabled | PARTIAL |
| 53 | Web | PARTIAL |
| 54 | Android | NOT RUN |
| 55 | iPhone | NOT RUN |
| 56 | Fold | NOT RUN |
| 57 | Tablet | NOT RUN |
| 58 | PWA | PARTIAL |
| 59 | RU/EN | PARTIAL |
| 60 | Dark/Light | PARTIAL |
