# V204: offline context publication

Adds a runnable boundary between normalized provider adapters and the existing
V203 HTTPS consumer. No provider feed, hosting, scheduler, credentials or production
configuration is activated by this change. No changes to Decision authority.

## Run

From `services/veto_intelligence`, in the existing Python environment:

```sh
python -m veto_intelligence.context_publisher --inbox /srv/veto-private/context-inbox.json --policy /srv/veto-private/context-policy.json --output /srv/veto-public/context.json
```

The parent output directory must exist. Run one writer, under an operator-owned
account; inputs and policy must not be writable by public clients. Output is
created with restrictive temporary-file permissions (0600). Serve it through a
same-user HTTPS publisher or explicitly provision a safe reader permission.
Expose ONLY `context.json`, never inbox, policy or the entire working directory.
Configure the existing server-only `VETO_PUBLIC_CONTEXT_URL` with its HTTPS URL.
Run the command at a cadence shorter than 5 minutes with an external scheduler;
configure no-store caching. Scheduling and HTTPS setup remain activation work.

## Contracts

Operator policy is strict JSON:

```json
{"version":"context-policy-v1","flow_sources":[],"world_sources":{}}
```

Empty lists publish no observations. After an actual rights/source review,
`flow_sources` contains approved exact source names; `world_sources` maps approved
exact source names to exact lowercase HTTPS hostnames. Subdomains are not
implicitly trusted. This file asserts an operator review, not an automated license
verification. Keep it separate from the upstream adapter's writable inbox.

Inbox keys: `version: context-inbox-v1`, `scope: PUBLIC_MARKET`, `observed_at`
(timezone-aware ISO timestamp), `flows`, `world`. Exact typed row fields are defined
by `Flow` and `World` in `context_publisher.py`; machine-readable contracts can be
obtained with `Inbox.model_json_schema()` and `Policy.model_json_schema()`.
There are deliberately no supplied real-looking market fixtures. Tests contain
explicit synthetic fixtures only.

Adapters must preserve original observation/verification timestamps. World asset
and transmission mappings must already be reviewed; this publisher does not infer
causality from locations. Ingesting headlines or quotes is not sufficient to
claim measured capital flows. Public source text must be sanitized upstream;
schema validation is not a substitute for reviewing source content.

## Failure behavior

- Reject private scopes, extra fields, malformed rows, duplicate JSON keys,
  nonfinite numbers, naive timestamps, unknown nodes and oversized input/output.
- The inbox envelope must be less than 300 seconds old and not future-dated.
- Source authorization is supplied only by policy, never a provider approval flag.
- Existing exporter quarantines duplicate observation IDs and drops stale,
  unauthorized and insufficient-quality evidence. An empty result means no
  publishable coverage, NOT evidence that the world is safe.
- World URLs require exact approved hosts, HTTPS, no credentials, query, fragment
  or nonstandard port. Publisher never requests these URLs.
- Original row expiry survives republishing. Public output is capped at the
  consumer's 512,000-byte limit.
- Validate and serialize before atomic file replacement. Failed publication
  leaves the previous file unchanged; its existing expiry still applies.
- CLI emits only counts, expiry and fingerprint on success, a generic failure
  status and nonzero exit code on failure. It does not log input values or paths.

Fingerprint is reproducibility metadata, not a signature. This command assumes
trusted local operator inputs, a single writer and an authenticated operational
deployment. It is not a public upload endpoint or a multi-tenant ingestion API.
