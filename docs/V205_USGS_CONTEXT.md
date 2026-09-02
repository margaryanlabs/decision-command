# V205: source-backed World collection

## Delivered

`veto_intelligence.usgs_context` fetches a fixed USGS M4.5+ past-day GeoJSON
endpoint, combines eligible seismic records with operator-reviewed VETO asset
exposure, optionally includes an existing capital-only inbox, and publishes through
the V204 atomic writer. No production activation or new dependencies.

```sh
python -m veto_intelligence.usgs_context --policy /srv/veto-private/context-policy.json --reviews /srv/veto-private/usgs-reviews.json --output /srv/veto-public/context.json
```

Add `--flows /srv/veto-private/capital-inbox.json` for real, normalized observations
from an independently approved Capital provider. No financial flows are inferred
from seismic facts, asset prices, or headlines. Without this input Capital is empty.

## Source semantics

USGS documents longitude/latitude/depth coordinate order, epoch-millisecond event
and update timestamps, a feed-generation timestamp, and automatic/reviewed/deleted
event states. This adapter accepts only reviewed earthquake records from a fresh,
count-consistent feed. `reviewed` is seismic review, not confirmation of a financial
impact or a numerical market confidence score.

Primary references:
- https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php
- https://earthquake.usgs.gov/data/comcat/index.php

## Two independent approvals

1. An operator must approve redistribution/source use in the V204 policy. The exact
   source key is `USGS / VETO exposure review`; its approved host must include
   `earthquake.usgs.gov`. No approved policy is committed by this change. Source
   review is an operational responsibility; this code is not a license grant.
2. Exposure review is required for EACH event and exact `updated` revision.
   An earthquake without this review is not automatically linked to BTC, oil,
   semiconductor equities or any other asset. Deleted/automatic/revised records
   and duplicate event IDs cannot reuse an older mapping.

Empty review book (safe default):

```json
{"version":"usgs-exposure-review-v1","reviews":[]}
```

Each review requires `event_id`, `source_updated_ms`, `review_id`,
`evidence_reference`, timezone-aware `reviewed_at` and `expires_at`, exact canonical
`affected_assets`, `severity`, `evidence_confidence` and `transmission_channels`.
See `ExposureReview.model_json_schema()` for the complete strict contract.
No example with fabricated production assets/confidence is supplied.

Severity, confidence and channels are VETO review judgments, NOT USGS-provided
market measures. They must be justified by the review evidence and remain
descriptive context, never profit probabilities. Public source/title/channel labels
identify VETO exposure review explicitly. Internal reviewer/reference values are
not published; a hash of the review participates in the opaque event identity.

The reviewed mapping is not known before its review time. It must refer to the
exact source update and cannot be future-dated. Its validity is capped at 24 hours
from review and 24 hours from earthquake occurrence. Re-fetching never resets
these times. Older events outside this deliberately narrow feed need another
explicit adapter/revalidation process, not an unlimited TTL.

## Transport, failure and scheduling

- Fixed HTTPS destination, no feed-supplied URL requests, no redirects. The
  production client has no ambient proxy/netrc credentials (`trust_env=False`).
- Ten-second overall timeout; five-second individual request timeout; bounded
  decoded body (2 MB), allowed JSON content types, HTTP 200 only. No retries inside
  a cycle, no accidental rapid polling on source errors.
- New successful snapshots replace prior rows, so source removal, review removal
  or revision invalidation does not leave old rows indefinitely. Failures retain
  the previous snapshot with its existing five-minute expiry; no false freshness.
- Optional Capital inbox must be fresh and contain no World rows. Individual flow
  timestamps and policy gates are retained. Failed input rejects the whole cycle;
  partial coverage is not silently presented as a complete successful refresh.
- Public output only, regular file, atomic replacement; do not expose inputs or
  reviews. Existing V204 output permission (0600) and HTTPS serving requirements
  apply. CLI logs only publication counts/fingerprint or a generic error.

For a single-writer deployment, use the command as a systemd `Type=oneshot`
service under an operator-owned non-root account with a timer:

```ini
[Timer]
OnBootSec=30s
OnUnitInactiveSec=60s
Unit=veto-world-context.service
```

`OnUnitInactiveSec` spaces cycles after completion, including failure. Provision
working directory, Python environment and explicit paths in the service. Keep one
writer per output and serve only the final file through HTTPS with no-store cache.
This is deployment guidance, not an installed/started timer or live endpoint.

## Deliberate limits

Only one physical-world source class is implemented. This is not a global news,
shipping or energy outage feed and does not provide automated market-impact
research. Reviewer tooling, additional adapters, source-rights approval, HTTPS
hosting, scheduler activation, Vercel/Supabase recovery and visual QA remain
separate. Collection does not wire itself into Judge or execution; the existing
World risk hook still requires explicit runtime integration.
