# HELIX Paper storage rollout

The bundle installs HELIX Paper storage on the Charts project `zomtqhwbkzvgbaxfzxvs` with the pilot disabled and no run, invite or customer history. Generate it from the reviewed release commit. It uses the ordered SQL already exercised for the Paper engine and adds the paid owner policies and entry gate in the same transaction. It must be applied to an empty HELIX Paper schema with the Charts HELIX billing migration already installed.

```sh
node scripts/package-veto-helix-paper-storage.mjs > /tmp/veto-helix-paper-storage.sql
sha256sum /tmp/veto-helix-paper-storage.sql
VETO_QA_POSTGRES_BIN=/path/to/postgres/bin node scripts/veto-helix-portfolio-postgres-qa.mjs
```

The QA command uses the `pg` driver or `VETO_QA_PG_DRIVER` to locate a separately installed copy. It starts disposable PostgreSQL and applies the bundle against a fresh database with the actual billing SQL and fixture identities. It checks settled and partial payments, duplicate notifications, cross-owner isolation, plans, refunds, concurrent entry during a refund and protective closure. It sends no payment or exchange request.

## Deployment and acceptance

1. Pin the release commit and confirm the target project, SQL digest, billing readiness and absence of existing Paper tables. Apply the generated SQL only as a separately approved Charts migration. The transaction aborts on an incompatible target or if the seed gate is enabled.
2. Check that the six paid-owner policies and the membership trigger are present, the pilot is disabled, and the run and invitation tables are empty. Confirm Charts health and the closed public checkout on the serving Render revision.
3. Certify a production-specific Paper runtime with healthy market data, a scheduled service, owner-scoped provisioning, restart and recovery checks, and monitoring. The current Edge worker is pinned to the QA project. The separate Render Spot worker does not process this Paper journal.
4. Verify the end-to-end owner delivery path and private checkout before requesting a control payment. Keep public checkout off until a real provider confirmation and paid access pass acceptance. The migration has no Mainnet order authority.

On a deployment failure the transaction rolls back. For post-install rollback, disable the Paper pilot and leave the journal intact for recovery. The worker needs to retain access to risk-mark and protective-close work for previously opened positions even after membership expires or is refunded.
