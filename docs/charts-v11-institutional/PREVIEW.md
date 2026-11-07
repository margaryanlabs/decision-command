# Preview delivery and reproducible local run

## Verified provider blockers — 2026-11-05

The verified runtime source is commit `7bb5e103` on `feature/veto-charts-v11`. The provider attempts below used the earlier UI commit `4671feb2c91e6abf50ff85effb7d26747c60d573` and were rejected before deployment; the final zoom correction has not been publicly deployed either.

### Render

The user explicitly confirmed **My Workspace**, `tea-dbjdk5k9v7es739q3scg`.
Read-only inventory verified existing static preview `veto-charts-v10-review`, service `srv-dblb9l59el5s73cheih0`, bound to canonical #704 with AutoDeploy OFF. Its LIVE deployment is parent commit `fa750861...`, **not this V11 delivery**. Existing legacy Monolith/screenshot previews use another repository and were left untouched.

The available Render connector can trigger its configured branch, but cannot change a service branch or deploy a specified commit. No Render CLI/API credential is configured in the executor. Repointing or updating the existing canonical branch just to get a preview would violate the isolated-branch scope.

An authorized attempt to create a separate Static Site, `veto-charts-v11-institutional-review`, with this exact repository/branch and AutoDeploy OFF returned **HTTP 400: `Hobby Tier is limited to 25 services`** before creation/build. No new service was provisioned. No existing service was deleted or changed; no paid resource was selected.

### Vercel fallback

Used the Vercel deployment skill and authenticated connector to inspect the existing `decision-command` project `prj_ZAePCwuUm6eDbyhs0Nq7NYtBI7Az` in team `margaryanlabs`, `team_yqBWofpR4TIix8zHOalN5lOq`.

An explicit **Preview**, exact Git branch/SHA, static React Charts build/output override request returned **HTTP 402 `resource_creation_blocked`: team has an overdue balance**. No deployment or URL was created. No billing/payment/protection/project settings were changed. A mapped CLI fallback is unavailable: Vercel CLI and its own credentials are not installed/configured here.

There is therefore **no verified public URL for the new V11 source**. The older Render URL must not be represented as this build.

## Local interactive application

```sh
git switch feature/veto-charts-v11
npm ci --cache /tmp/veto-npm-cache --no-audit --no-fund
npm run dev -- --host 127.0.0.1 --port 3000
# Open http://127.0.0.1:3000/veto-charts
```

The full VETO production build was also executed. To serve its Nitro output locally:

```sh
npm run build
HOST=127.0.0.1 PORT=3000 node .output/server/index.mjs
```

For the isolated review entry mounting the **exact same React experience**, without authenticated-shell/server integrations:

```sh
npm run build:charts-review
node scripts/prepare-charts-render-preview.mjs
node node_modules/vite/bin/vite.js preview --config review/charts/vite.config.ts --host 127.0.0.1 --port 4310
# Open http://127.0.0.1:4310/veto-charts/
```

These localhost addresses are reproducible local endpoints, **not public hosted previews**. The product requests real Hyperliquid candles and shows explicit failure/stale states if unavailable. The recorded exchange capture is used only by QA interception, never as a product fallback.

## Hosting next step

The account owner can resolve the Render service quota or Vercel balance, or provide supported access to manually deploy the feature commit on the already-isolated Render preview. Then deploy the exact feature SHA, verify provider terminal status and independently test the opened page. No paid upgrade or production deployment is authorized by this document.
