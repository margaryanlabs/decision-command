# LABS-001 / LABS-002 — initial recovery gate

Classification: Confidential / Founder only operational scope. Git access is not founder application authorization.
Observation date: 2026-12-01. Status: PARTIAL. No deployment or runtime verification.

## Baselines
- Main: 5b2351317f6ea7721cfd55e0d6f90cdc26f3ac05 (1831 blobs, complete tree).
- Commercial release branch: a9a2cf6de27505abe5bf2fa5bca1b009e0cab607 (3993 blobs, complete tree; not a verified live SHA).
- Advanced Intelligence: ece36d5ae1a38ceb60e759de08d73ef6292fa725 (4124 blobs; tree observed).
- Unified commercial PR #989 is a draft HOLD; do not merge LABS into it.
- First 300 branches and 300 PRs: repository-inventory-20261201.json. Further pages, deleted refs, historical artifacts and exact runtime receipts remain to be recovered. Tool-call limits prevented full enumeration.

## Reuse rather than fork
Canonical initial technology registry: https://github.com/margaryanlabs/decision-command/blob/ece36d5ae1a38ceb60e759de08d73ef6292fa725/research/advanced-intelligence/technology-registry.json
Existing 29 entries below retain upstream status labels; none promoted by this audit. LABS should project that registry by immutable SHA and extend using versioned contracts, not fork its evidence or create another financial reasoning engine.

| ID | Owner | Upstream status |
| --- | --- | --- |
| financial-reasoning | AI | source-reviewed |
| financial-memory | AI | code-located |
| market-memory | Charts | code-located |
| decision-memory | Core | code-located |
| evidence | Core | code-located |
| challenge | AI | source-reviewed |
| hypothesis-book | AI | code-located |
| regime | Core | code-located |
| event-graph | EYE | candidate |
| impact | EYE | code-located |
| contagion | Core | code-located |
| scenario | EYE | code-located |
| historical-parallels | EYE | code-located |
| time-machine | EYE | code-located |
| risk-firewall | Core | candidate |
| risk-budget | Charts | code-located |
| strategy-lab | Core | code-located |
| sentinel | Core | code-located |
| research-council | AI | source-reviewed |
| helix-quant | HELIX | historical-negative-receipt |
| finance-benchmark | AI | source-reviewed |
| model-gateway | AI | candidate |
| blind-spot | Core | candidate |
| decision-replay | Core | source-reviewed |
| financial-dna | Core | not-audited |
| neural-search | Core | candidate |
| knowledge-graph | Core | candidate |
| digital-twin | Core | candidate |
| learning-loop | Core | candidate |

Existing research service: services/veto_research; GENESIS migrations, Financial Memory, Research Council and tests. Existing Synapse gateway: src/routes/api.veto-synapse.ts. Existing research and decision memory: services/veto_intelligence. Upstream ADV014D4 remains HOLD for immutable source archive, independent evaluation and full checkout raw-format validation. Historical benchmark receipt: 6 tests passed as reported in upstream receipt; no competitor runs or verified held-out split. Not rerun here.

## Additional recovery queue
PR #987 AI V3, #984 CoPilot, #983 Mobile, #969 EYE, #965 HELIX research, #962 Council, #946 Global, #923 model lab, #922 Portfolio, #920 Invest, #856 GENESIS acceptance, #855 GENESIS/Synapse integration, #765 Charts release. PR metadata is not a readiness receipt.
Prediction, VETO Connect, Enterprise, VETO NEXT, all nine Frontier charters, historical datasets and rights: RECOVERY REQUIRED until original evidence is located. Financial Decision Genome and Financial Verification Network: research hypotheses, not proven technologies.

## Architecture decision (provisional)
Separate labs/ build and server runtime, isolated branch from main so the current release is untouched. Reuse versioned shared CORE contracts after review. No public web import, no production DB writes, no infrastructure creation. All integrations read-only until separately gated. Server-side founder identity and role validation precede preview; never rely on client route protection. Source-controlled metadata only; no raw private datasets, credentials, customer records or model keys. No new paid resources.

## Acceptance gates
1. Complete pagination and reconcile duplicate/moving refs; inspect prioritized historical trees and actual file evidence.
2. Map registry dependencies and runtime/rights receipts, mark unknowns explicitly.
3. Verify identity provider and isolated storage authorization; build standalone shell only after security design.
4. Verify private preview capacity without consuming the active Unified QA services.
5. Native tests and full checkout required; no tests run for this documentation-only increment.

Do not merge, deploy, provision, bill or activate trading from this recovery tranche.
