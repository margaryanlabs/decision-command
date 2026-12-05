# Mobile commercial acceptance — P0.25

## Current status: HOLD

Observed revision before this gate: `48d205595567564ab253c5528cb4047fb9276c02` (PR #1018).
GitHub Actions run [47127405470](https://github.com/margaryanlabs/decision-command/actions/runs/47127405470): startup_failure, no jobs returned. Root cause not available in job logs. PR reported mergeable, not accepted. No merge or deployment.

Exact local copies of the comparison render policy, performance metrics, interaction plan and document workspace test pairs matched the eight Git blobs at that revision. Node v22.16.0 ran 12/12 isolated tests successfully. This runtime is older than the declared >=22.21.1 requirement. The environment could not resolve GitHub/npm; no complete checkout, dependency installation, generated chart source, Vite build or browser acceptance was performed.

## Single machine gate
From a clean checkout of the intended commit, with the declared Node version and existing mobile dependencies/browser already installed:

```sh
cd mobile
npm run qa:acceptance
```

Runs registered unit tests, staged-source compile, static HTTP smoke, existing browser matrix plus live chart geometry, performance and CDP interaction, and strict canonical read-only API preflight. Stops on first blocked stage. Creates an isolated JSON report directory per invocation. Does not install dependencies, create paid infrastructure, activate feature flags at build time, or deploy. The three live QA flags only activate test scenarios. Machine PASS is not commercial acceptance; performance receipts contain measurements, not an approved device SLA. Manual tests remain NOT_TESTED.

## Release matrix
| Area | Current disposition |
| --- | --- |
| Charts rendering, AutoScale, multi-chart, gestures | Changes committed; full build and live device QA pending |
| AI & CoPilot context, Composer, evidence | Changes committed; integrated authenticated flow pending |
| Invest, Portfolio, EYE | Existing navigation and workspaces; full route/financial acceptance pending |
| Voice, CSV, PNG/PDF | Local inspection and gated private components; semantic document/voice acceptance pending |
| Auth, entitlements, two-user isolation | Authenticated acceptance required; anonymous preflight insufficient |
| PWA, Android, iOS, Fold | Existing build paths; actual physical-device checks required |
| Production | HOLD until machine checks, manual acceptance and owner review |
