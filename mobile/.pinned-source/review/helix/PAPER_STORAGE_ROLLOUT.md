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

## Owner control invoice

After delivery acceptance and owner approval of the amount, set `VETO_CHARTS_HELIX_CONTROL_OWNER_ID` to the verified Charts Auth owner UUID and `VETO_CHARTS_HELIX_CONTROL_ORDER_UUID` to one newly generated UUID. The existing checkout page at `/billing?plan=HELIX` admits only that verified owner for that single monthly $149 order. Set `VETO_CHARTS_HELIX_CONTROL_CHECKOUT_ENABLED=true` only for the controlled window. Delivery certification and the two installed Charts schemas are required. Keep `VETO_CHARTS_PAYMENTS_ENABLED=false` for the controlled run.

To stop new payment attempts, turn the control checkout switch off. Retain both identifiers and merchant credentials while the issued invoice needs callbacks, refunds or reconciliation. Reconciliation requires the exact stored owner, order and provider binding, a signed webhook or the authenticated owner's manual reconciliation, plus a matching server-fetched receipt. If an attempt expires or fails, inspect provider and ledger status before authorizing any replacement. Record the production callback and the buyer's active entitlement before considering public sales.

For a standard Charts control invoice, use `VETO_CHARTS_CONTROL_OWNER_ID`, `VETO_CHARTS_CONTROL_ORDER_UUID`, `VETO_CHARTS_CONTROL_PLAN` (`PLUS` or `PRO`), `VETO_CHARTS_CONTROL_CYCLE` (`monthly` or `annual`) and `VETO_CHARTS_CONTROL_CHECKOUT_ENABLED`. Each configured slot opens one fixed owner, plan, cycle and order. The same reconciliation rules apply. The slot is exclusive with the HELIX configuration, so keep its identifiers until the invoice is resolved or standard public reconciliation takes over.
