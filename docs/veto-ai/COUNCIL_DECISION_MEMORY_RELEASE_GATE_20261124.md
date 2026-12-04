# Council Decision Memory release gate

Migration 002 is for the dedicated Intelligence PostgreSQL database, not the Charts database. Apply only after a backup and an isolated migration/role-policy test. Set VETO_GLOBAL_COUNCIL_MEMORY_ENABLED=true on the existing Charts gateway and private Intelligence API only after the migration succeeds. Default disabled. No new services.

The actor-scoped archive stores completed and incomplete model reports with evidence hash and full-report digest; no exchange keys, balances or real holdings. The API reserves the request ID and quota in one transaction before model calls. Replaying an identical request ID returns the stored report without model spend; in-progress duplicates fail closed. A crashed pending reservation is not automatically re-executed. Research history exposes the most recent 20 completed archive records and validates the full report hash on read.

Before enabling: verify two-actor isolation with actual API role; verify completed rows cannot be mutated; verify a quota rollback and concurrent duplicate requests; confirm the current private service and production deployment use the same API version. Run full typecheck, Python tests, browser and real-provider QA. Migration not applied by this commit.
