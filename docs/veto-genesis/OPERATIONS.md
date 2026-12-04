# Operating Genesis, Synapse and HELIX

## Prerequisites

The draft deploy/render.genesis.yaml defines proposed independent Frankfurt services. It leaves the existing Charts service, domain and deployed release untouched. Use fixed approved Git SHAs. Compute and two isolated databases require cost approval. Start with an empty dedicated Intelligence database and an empty dedicated execution database. The existing Charts Supabase remains the authority for tenant authentication, exchange credentials, mandates and the execution ledger.

1. Apply migrations/001_genesis.sql under services/veto_research as the Intelligence migration owner. Use separate database logins inheriting veto_research_api and veto_research_worker. The private gateway receives only the API role. Ingestion and compute receive only the worker role. Use a direct PostgreSQL connection or a pooler which preserves transaction-local authorization.
2. Apply migrations/001_spot_worker.sql under services/helix_execution to the dedicated execution database. Use a separate login inheriting veto_helix_worker. The execution configuration owner holds the ability to insert/change mandates. No Research role connects here.
3. Create a private object-storage bucket policy scoped to research/v1 and configure write-once content keys, separate backup permissions and retention. Supply the worker S3 endpoint and separate credentials. API has no S3 key. No bucket public access is required.
4. Deploy the candidate services with trading dispatch and external AI disabled. Verify the private API and worker heartbeats. Charts SSR uses VETO_RESEARCH_PRIVATE_ORIGIN (the Render Internal address, with scheme and port), VETO_RESEARCH_GATEWAY_TOKEN, VETO_SYNAPSE_OPERATOR_IDS and VETO_SYNAPSE_OPERATOR_ENABLED. VITE_VETO_SYNAPSE_OPERATOR_UI controls whether the route/panels appear in a candidate build. The gateway accepts the operator's verified Charts identity and applies the server allowlist before contacting the private service.
5. Configure the hosted provider only after its data-handling decision. The service uses a server-side key, a pinned model, store=false, bounded tool rounds and per-operator quotas. Tool evidence fields are allowlisted. Operators use the research question field for market context. The personal or exchange credential store is outside the Research API.
6. Keep autonomous venue certification off until the release gate for funding, strategy, risk, authentication and live execution has passed. Production activation and use of funds are separate approvals.

## Running and testing

- Research API: cd services/veto_research, install requirements.txt, run uvicorn veto_research.api:app.
- Research worker: python -m veto_research.worker. Set RENDER_GIT_COMMIT on Render or VETO_RESEARCH_REVISION locally. The worker stops claiming jobs when signaled. Interrupted work can be reclaimed when its lease expires. The result writes are fenced with the original lease.
- Data acquisition: python -m veto_research.ingest archive --symbol BTCUSDT --market spot --interval 15m --months 2025-01 2025-02. For USD-M declare funding-step-ms. The archive command downloads bounded official settlement windows or accepts a separately captured settlement JSON. The archive importer verifies ZIP checksums. Use reproduce with an operator-supplied recorded Q-002 bundle for independent reproduction.
- Decision receipts: python -m veto_research.ingest receipts --input path/to/verified-projections.json. The operator export contains the owner, timing, symbol, mode, regime, verdict, reason code and evidence hash. Full user financial records and keys stay with their source. The SSR gateway also projects recent HELIX Paper WAIT receipts under the verified user’s existing Supabase RLS. Continuous archival and Live receipt publication still need a separately verified event mapping.
- HELIX Spot process: cd services/helix_execution, install requirements.txt and run python -m helix_execution.spot. Shadow mandates observe closed 4h BTC/ETH bars and public spreads. The original Spot gateway independently applies its own constraints. The candidate's Spot strategy emits long entries only. Protective and discretionary exit policy acceptance remains a release requirement. Perpetual reconciliation retains the pre-existing command npm run worker:charts-perpetual and stays disabled.
- One local command for the new integrations: from the repository root, install both service requirements and pgserver==0.1.4 in a dedicated QA environment, then run python -m unittest discover -s services/veto_research/tests -v. See the PR for independent Charts and execution checks.

The review CLI uses a separate veto_research_reviewer login. Reviewers use python -m veto_research.review with a candidate, a later dataset, and a decision. It rejects review by the training requester and any overlap with the original evaluation. Shadow approval requires improvement over the reference probability in the block-bootstrap lower bound. A separate research_champion_approved review binds the same shadow evidence. Registry status is exposed in model comparisons. A research promotion has no trading or automatic deployment authority.

## Monitoring and recovery

| Signal | Investigation or recovery |
|---|---|
| Research worker heartbeat stale for 2 min | Confirm DB reachability and worker logs. Stop the failing release. After the lease expires, restart the last verified SHA. |
| Uncompleted queue with repeated attempts | Inspect job ID and source health; preserve the original snapshot. Review bounded failures before opening a new job. |
| Object missing or checksum mismatch | Withhold affected evidence. Restore the object from the independent copy and verify checksums against the published manifests. Never replace the manifest silently. |
| Provider access or rate errors | Disable external AI and confirm workspace and research jobs continue independently. |
| Spot order dispatch unknown | Hold further submissions for the account. The gated HELIX recovery process uses the exact durable decision-to-order locator and the existing signed exchange reconciliation. Keep failures blocked until a terminal ledger result. Configure VETO_HELIX_RECOVERY_ENABLED in the worker and VETO_HELIX_SPOT_RECONCILIATION_ENABLED on the server when recovery is separately accepted. Revoke consent for new orders independently. Use manual incident review when the gateway cannot prove a matching durable order. Never retry by creating a new order ID. |
| Emergency stop | Revoke consent and use the existing server-side account stop, then mark the separate worker mandate halted. Check outstanding orders and reconcile. Disabling the process alone does not cancel an exchange order. |

PostgreSQL backup operators keep encrypted dumps separate from runtime overhead. Test restoring both DBs without execution credentials and with the Venue gateway disconnected. Compare row counts and lease/mandate states, reset any ambiguity only after authorized review, and recheck content hashes against the object mirror. Default release gate requires a documented successful restore, hosted health checks and retention/SLO measurements. No automatic writeback to production.

## Release checklist

- [ ] Rebase and verify #855 against current #854 and the HELIX stack. Run TypeScript, Charts SSR, SQL migrations and browser integration.
- [ ] Confirm Render LABS budget, credential role isolation, DB backup retention, object policies and private network reachability.
- [ ] Capture separately the exact candidate SHA, migration IDs and deployment receipts.
- [ ] Confirm operator auth across Charts, HELIX and Research Workspace for RU/EN, narrow viewport and folded/unfolded review.
- [ ] Verify scheduled historical freshness, independent holdout, shadow scoring, Champion/Challenger human review and verified event publication.
- [ ] Verify the HELIX strategy does not enter on stale inputs, stock/account limits and protective exits work, ambiguous orders fail closed and duty operator can halt/reconcile.
- [ ] Verify Futures/Perpetual venue permissions, mark/funding, margin, order/position reconciliation and emergency protection separately.
- [ ] Obtain separate approval and release evidence for any production deployment or real-money use.
