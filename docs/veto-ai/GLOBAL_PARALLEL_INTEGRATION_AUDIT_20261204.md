# Parallel integration audit — 2026-12-04

Release HOLD. Read-only comparison before integration. No branch merged, no deployment.
Common comparison base: `1ea382c57a163847e753d213e43e9aa6c2538ca1`.
These are frozen inspected heads, not instructions to freeze active departmental development.

| Workstream | PR | Inspected SHA | Ahead / behind common base | Changed paths |
|---|---|---|---|---|
| Global | #1038 | 89cc0fa6ecb5cd5cd8f19bab91678824c7ccbef2 | 314 / 0 | 113 |
| Mobile P17C2 onward | #1018 | 23eaebb2e16b695c8ee4e82dadd4cf401490ed67 | 57 / 0 | 111 |
| Hybrid UHI | #1044 | b03ed4cda1be4563164fcef9c369fcfc8062cc25 | 152 / 0 | 130 |
| Native AI stacked candidate | #1058 | 8e289caa8ac0cbc039b4bd5f02a80308ca42a045 | 36 / 0 | 57 |
| CORE replay | #1019 | a640a6d10fc9099665e8e04a6d3caec1814ecbe0 | 2 / 22 | 4 |
| Pinned level Ask VETO | #1039 | 827a6eecdb7bef29aa547873861516b99bd10006 | 1 / 0 | 3 |

## Path-level intersections
Compared all 15 pairs from the six returned compare manifests. These are possible reconciliation points, NOT proven textual merge conflicts; even non-overlapping paths may have API incompatibility.

| Pair | Path(s) | Preserve and verify |
|---|---|---|
| Global / Hybrid | src/components/ai/veto-ai-dialogue.css; src/components/ai/veto-ai-dialogue.tsx | QRE design, current turn context, UHI activation and fallback/consent |
| Global / Hybrid | src/routes/api.veto-synapse.ts; tests/veto-synapse-gateway.test.mjs | Exact actor scope, existing authorization, default-off UHI, request contracts and denial cases |
| Global / Native | src/domain/veto-portfolio-what-if.ts | Capital conservation, numerical integrity and native scenario input contract |
| Global / Pinned | src/components/charts/veto-charts-context-panel.tsx; src/domain/chart-analyst-tools.ts | Pinned-level origin/revision, scenario challenge, fusion quality and owner isolation |
| Hybrid / Native | services/veto_research/veto_research/api.py | Native proof receipt and UHI route/quotas/consent |
| Native / CORE | services/veto_research/tests/test_contextual_agent.py; services/veto_research/veto_research/contextual_agent.py | Archive observation/availability clocks, native evidence and replay boundaries |

No shared changed paths reported for Mobile against these five candidates. That is NOT proof of compatible transport, authentication, response schemas or document intake. CORE is behind the comparison base; its compare list is against its merge base, not a clean replay onto current base.

## Proposed integration order (not executed)
1. Re-read all active PR heads before any write. Preserve original branches; use a separately approved integration candidate.
2. Reconcile CORE + Native + Hybrid backend and contract tests first, preserve default-off controls and actor boundaries. No live migration or external inference.
3. Reconcile Global / Hybrid dialogue and Synapse, Global / Native portfolio math, Global / Pinned chart tools by exact diffs, not wholesale replacement.
4. Add Mobile against verified API contracts and validate native chart / AI / secure document flows; confirm its original master-plan scope and current head.
5. Run exact integrated SHA QA on existing approved resources: Node/Python, typecheck/build, two-account and RLS, browser and device, owner acceptance.
The earlier Mobile handoff #1007, AI V3 #993 and acceptance candidate #1006 are reported merged, which does not certify the new heads. Native #1058 is stacked: do not independently merge its ancestors a second time. Departmental PR descriptions report local tests but this audit did not re-execute them. Latest revisions outside these inspected PRs may exist. Full integration and production approval remain HOLD.
