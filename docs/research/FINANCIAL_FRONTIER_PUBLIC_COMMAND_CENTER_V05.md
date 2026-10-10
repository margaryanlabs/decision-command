# VETO Financial Frontier · Public Research Ledger v0.5

**Branch:** `feature/frontier-public-ledger-command-center-20261010`  
**Parent:** website integration PR #460 → Project Zero lab PR #449 → E1 research PR #447

## Architectural change

The `/research` page now has a genuine **Research Command Center**, but not a fabricated "live AI institute". The UI reads the explicitly reviewed, version-controlled file:

`public/research/frontier-ledger-v1.json`

It is a **snapshot**, not a Supabase DB connection, browser-to-private-SQLite bridge, background scheduler or feed of continuous AI activity. It does not change VETO trade execution, cash handling, admission or the research protocol.

The first snapshot is an **editorial bootstrap** based on existing documented E1/E1a research: **2 documented hypotheses, 1 published P04 study, 0 recorded new computational experiments, 0 completed cycles, 0 published AI reviews, 0 verified discoveries**. These are accurate for the *published ledger*; they are not universal claims about all privately held research.

The existing P04 findings remain a *separate reported study*, not synthetic SQLite experiments. They do not gain "independently reproduced" status through being displayed on the site.

## How actual future evidence reaches VETO

An authorized operator runs the laboratory in an isolated Python environment, archives market data and receipts, then executes a bounded E1a `cycle` or `mission`. After manual scientific/privacy review, the operator explicitly exports the public metadata:

```bash
# From repo root. Offline only, does not run paid agents:
python -m research.financial_frontier_lab.cli publish-ledger \
  --home research/financial_frontier_lab/.local \
  --output public/research/frontier-ledger-v1.json \
  --approve-publication
```

Then REVIEW the generated Git diff, especially evidence counts, dates, authority gates and published URLs. Commit the reviewed file in a PR and check Vercel Preview before merging. **This command does not upload, commit, deploy, schedule anything, or copy private SQLite to Vercel.** No arbitrary agent text is published.

The exporter reads SQLite **read-only**, accepts only known reviewed E1/E1a hypotheses, validates stored experiment and cycle fingerprints, checks mission artifact integrity and foreign references, and publishes only finite numeric summaries and stable role metadata. It never publishes LLM text, instructions, user details, private source paths or provider tokens. Unknown statuses or evidence fail closed.

The browser verifies the strict JSON schema. Reviewed exports also undergo a content SHA256 check using browser Web Crypto. SHA256 identifies a changed snapshot; it does not establish ownership or authenticity of upstream exchange records.

The command center displays hypothesis cards, actual executed experiment records, research cycles, new unverified question counts and role-specific scientific review history. If JSON cannot load or fails integrity validation, the UI shows **UNAVAILABLE** rather than a misleading zero or fallback demo.

### Publishing a real run

```bash
python -m research.financial_frontier_lab.cli fetch-binance --symbol BTCUSDT --limit 1000
python -m research.financial_frontier_lab.cli cycle \
  --csv research/financial_frontier_lab/.local/binance_futures_BTCUSDT_15m.csv \
  --source 'BINANCE_USDM:BTCUSDT:CLOSED_15M_BARS'
python -m research.financial_frontier_lab.cli publish-ledger \
  --approve-publication
```

**Caution:** E1a is exploratory, historical L2 is not established, scientific novelty and trading alpha are not proven. An observation logged in SQLite is not equivalent to an independent replication. Review original rights/provenance before publishing even metadata.

### Data exposure policy

- A public record includes: hypothesis ID, fixed approved title and status, experiment ID, limited descriptive metrics, source data SHA256 fingerprint, execution timestamp, status, cycles/negative-control metadata and review role/state.
- A public record excludes: provider keys, raw market CSV, private file paths, local SQLite, AI dialogue, confidential hypotheses outside the E1 allowlist, internal customer data, any trading authority.
- `tradeAuthority` must remain `BLOCKED`. No UI control can submit orders.
- Initial bootstrap has `snapshotSha256: null` and `generatedAtUtc: null` because no exporter has yet generated this publication. It must never be misrepresented as an actual recorded scientific execution.

### Checks

```bash
PYTHONPATH=services/veto_intelligence:. python -m unittest discover \
  -s research/financial_frontier_lab/tests -p 'test_*.py' -v

npm run typecheck
npm run test:design-system
npm run build
```

GitHub Actions still has a startup issue in this repository; Vercel Preview checks are separate and do not imply GitHub CI success.

## Remaining before genuine continuous autonomous science

A hosted, access-controlled worker with strict resource caps, encrypted durable research archive, source-provenance verification, cost controls, scientific human-review gates and an explicitly scheduled publication process. None of this is enabled merely by adding a static web page or publishing a JSON file.
