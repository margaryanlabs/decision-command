# Founder P0 · VETO Quant V3

The existing checkout stays in /opt/margaryan/veto. Export the reviewed commit with git archive into a separate directory. Keep vps/.env mode 0600, the original docker-compose.api.yml, Dockerfile.api and the local API image. No command here starts a second database. The release script uses the existing veto-quant-v3 Compose project.

## Operator sequence

1. Run `bash audit.sh` to inspect host settings, container status and timestamp coverage. Then use `bash release.sh check` to inspect the current API. A fresh last candle only confirms the last close. Check the missing count separately.
2. Use `bash release.sh stage`. This builds the dedicated API image from an archive without local credentials. It provisions a dedicated ClickHouse reader and checks its grants, rejects role membership, verifies authentication and reads both history and recorded macro receipts in a temporary container without a host port. It does not alter the writer. The generated reader password is stored under /etc/veto-quant-v3/reader.env, accessible only to root.
3. Run `bash release.sh activate` for an API-only cutover. It runs the candidate checks again and attempts automatic rollback if readiness or the functional probe fails. Verify docker health yourself. `bash release.sh rollback` restores the previous local API. Stop the connector first when rolling back, since the prior API used writer credentials. Leave the history volume intact. If credentials or the Compose overlay change, check the ClickHouse grants and health again.
4. Keep the origin on 127.0.0.1:18080. The API receives no Redis, writer, macro-provider, exchange or administrator credentials. API readiness tests access to three tables. It does not claim worker health, study validity, data rights or 300-bar coverage.
5. The VETO account must have a dedicated service-auth policy and Worker Secrets named QUANT_ACCESS_ID and QUANT_ACCESS_SECRET before connecting. Keep preview URLs off. Confirm the tunnel configuration requires the matching Access audience, the ingress path is bounded, and the catch-all is HTTP 404. Publish a proxied quant CNAME only after validating the policy, connector and API.
6. With the account owner’s approval, use `bash connect.sh` from the extracted founder directory in a trusted root terminal on margaryan-core-01. Supply a short-lived Cloudflare API token restricted to the VETO account and, if possible, the VPS outbound IP. The connector setup needs Cloudflare Tunnel Edit for token retrieval and Workers Scripts Edit for secret binding. This temporary token can edit sensitive resources. Revoke it after the command, even on failure. Never paste it into chat, shell arguments, files or CI. The script checks API health, the exact VETO account, private Worker settings and tunnel destination. It saves the connector credential locally and uploads the existing internal token only as a secret on veto-signature-founder. Cloudflared receives a systemd credential. Never send a dashboard installation command containing a token to a chat.
7. Inspect `systemctl is-active veto-quant-tunnel.service` and check the authenticated app candle response for X-Veto-Source equal to quant. Anonymous calls to quant must be denied. A venue fallback is not proof of a functioning tunnel. To isolate an incident, use `systemctl disable --now veto-quant-tunnel.service` and review service credentials and the Access policy before recovery.

## Operations and recovery

Keep the original study immutable. On the current schedule the 10 January proposal would need available hours from 2 January 16:00 UTC through 9 January 23:00 UTC inclusive. The audit count is preliminary. Check payload integrity, completeness, time alignment, panel inputs, Sentinel gates, persistent receipts and clock sync before preregistration with a new ID. No new study is enabled here.

Suggested monitoring covers API health every 30 seconds, last successful close per venue and symbol, missing bars, macro receipt age, panel write latency, disk pressure, certificate validity, tunnel availability and expiry of Access credentials. Use delivery tests before relying on alerts. A failed study must stay visible even if ingestion is healthy.

Before changes to storage, take an encrypted off-host ClickHouse backup of the journal, schema, grants and research tables. Record the last observed and received timestamps, row counts and digests for comparison. Store secret backups separately with restricted recovery access. Keep the original Vault key. Restore into isolated storage with no active workers and compare counts, digests and read-only replay before declaring recovery successful. Never archive a running database directory as a verified backup. Redis only carries temporary health information. Backup scheduling, retention and restoration remain unverified.

For old Render databases, request snapshot dates, retention and read-only export availability without changing the subscription. Preserve originals. Restore a copy with networking and execution disabled, inventory encrypted columns, match keys and compare evidence before any selective import. Do not merge obsolete QA accounts or capabilities into the founder environment.

## References

- [Cloudflare connector package repository](https://pkg.cloudflare.com/)
- [Connector run parameters](https://developers.cloudflare.com/tunnel/reference/run-parameters/)
- [Access service tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/)
