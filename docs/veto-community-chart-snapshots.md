# VETO Community — Chart Snapshot Evidence V1

## Implemented (draft release)

- **Actual chart capture:** From the Charts research menu, the user can send the actual currently rendered VETO SVG candle chart into the Community Idea Studio. The capture works only with `READY` observed candles, not stale/no-data/replay screens. The SVG is rasterized in the browser with computed CSS styles and a visible symbol/timeframe/UTC capture footer. It does not fabricate any candles, fills or returns.
- **User uploads:** In the Idea Studio's Reasoning step, users can attach a JPEG/PNG/WebP from their device. The browser re-encodes it as a bounded WebP, stripping image metadata. This path is labeled **Member-supplied image**, separate from an automatic Charts capture.
- **Private draft:** image data remain in `sessionStorage` until intentional publication. No image upload before the member signs in and publishes.
- **Public idea attachments:** Once the idea is created, the browser uploads the WebP file to an owner-scoped path `<ideaId>/chart.webp` in the private Charts bucket `vc-community-charts`, and inserts a one-to-one immutable metadata record. If upload fails, the idea remains published without a fake attachment and shows a retry notice.
- **Reader access:** feed and idea detail retrieve short-lived 10-minute signed URLs only for images attached to published ideas; no public bucket, no public direct URLs. Moderator hiding removes access to new signed URLs; previously issued URLs may stay valid until expiration.
- **UI:** bilingual RU/EN file picker, preview, removal, source/time disclaimers, mobile thumbnail and full-detail view.

### Server migration — APPLIED

Only to the LABS2 consumer **Charts Supabase** project `zomtqhwbkzvgbaxfzxvs`:

`veto_charts_community_chart_snapshots_v1` from `supabase/charts-migrations/20261112140000_veto_community_chart_snapshots.sql`.

Verified:
- Bucket exists, **private**, WebP only, maximum 2 MiB.
- Snapshots table RLS on; anonymous INSERT denied, authenticated UPDATE denied, owner INSERT column granted.
- Storage has separate authenticated owner INSERT, published/owner SELECT, and DELETE for **unlinked** upload cleanup. No policy allows replacing a bound image.
- Existing Intelligence and Paper trading databases untouched.

### Honesty boundary

Screenshots are user-submitted and **not independently certified**. A signed image URL proves only that the app stored a file, not that the underlying market prices, annotations or predictions are authentic. The first idea text snapshot is frozen separately from the attached picture. Never label an uploaded image `Paper Verified`, `Forward Verified` or `Trusted Provenance`.

### Verification and release blockers

- Render isolated preview build `dep-dbqre75bedkc73eh1v40` is **Live** at `https://veto-community-safety-qa.onrender.com/community/`; strict TS, Charts TS, Community test gates and Vite build passed.
- Static preview lacks real member Auth, so upload, Storage RLS, anonymous signed-URL reads, image rendering and live SVG capture are **not yet end-to-end verified**. A real browser/two-account test is required before merge to the production Charts branch.
- Browser automation provider currently has insufficient balance; do not silently assert mobile screenshot QA.
- No current live Render Charts service or production domain switched. Central release manager must coordinate with parallel modules before release.
- Supabase Security Advisor continues to flag pre-existing moderator SECURITY DEFINER RPCs for audit, not the new snapshot tables.
