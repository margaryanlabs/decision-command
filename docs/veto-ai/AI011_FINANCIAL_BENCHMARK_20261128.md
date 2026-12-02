# AI-011 — Financial benchmark and activation integration gate

Existing finance_benchmark.py is exact fact/source matching (not a semantic reasoning judge); SEC PIT and official macro suites cover labelled arithmetic and provenance, Model Lab tracks offline challenger evaluation. Preserve these. New activation_benchmark.py executes 13 visible synthetic integration cases in eight categories: numerics, point-in-time, data quality, challenge, evidence, abstention, authority, privacy. Case definitions are public and developer-authored; NOT a blind held-out benchmark. Uses actual module code and local filesystem objects; mocked LLM transport and DB index. No market network, training, paid inference or competitor calls.

Run from exact checkout: PYTHONPATH=services/veto_research python -m veto_research.activation_benchmark --revision "$(git rev-parse HEAD)" --output activation-benchmark.json . Output exclusive-create, per-case results and local elapsed time, suite file SHA, declared source SHA (caller must independently attest checkout), failure count, nonzero exit on any failed case. Manual workflow adds baseline suites and uploads report even if gate fails after report generation. Do not treat absence of report as a pass. Native CI startup_failure still blocks certified run. Local timing is not production p95. Cost and model quality unknown; no UI change, deployment, DB mutation, new resources.

## Independent evaluation protocol (not executed)
1. Freeze an independently labelled, privately held suite before candidate access: date/source/vintage hashes, actual availability, gold numbers with units and tolerance, expected abstention/contradiction, venue/timeframe, independently signed manifest. Separate training, development and test periods and deduplicate source identities. Avoid overlapping horizons and use chronological blocked bootstrap for paired comparisons.
2. Cover nine existing domains; include missing/stale data, revisions, mismatched assets/units, deliberately conflicting sources, unsupported causal claims, context injection, and sensitive input. Match question scope and source access for each system. Report eligible, missing, abstained and incorrect separately. No unsupported precision/recall from absent answers. Numerical error and provenance evaluated independently; blind human reviewers for causal reasoning and usefulness. Include actual end-to-end latency and provider token/cost receipts, not list price estimates.
3. Compare VETO rule-based and externally routed paths separately; compare other products only with lawful access and same point-in-time data. Explicitly label unavailable competitors, no invented scores. Preregister sample sizes, minimum practical effect, paired confidence intervals, multiplicity adjustment and safety gates before tests. Current exact-match scorer cannot alone establish general financial reasoning quality.
4. Never equate triggered hypothesis conditions, challenger holdout, or a synthetic pass with trading profitability, calibrated probabilities, production readiness, or training a foundation model. No self-promotion or automatic release.

## Native runner for frozen spot data

Use an evaluator-prepared archive of BTCUSDT, ETHUSDT and SOLUSDT one-hour observations. Pin the challenge and gold file hashes outside the run directory. Give the inference process the challenge file and its content-addressed archive. The evaluator keeps the gold file in separate storage and pins the recorded submission before scoring.

| File | Required fields |
| --- | --- |
| Challenges | `version` = `native-spot-holdout-challenges-v1` and `cases`, 1–500 rows with `case_id`, `symbol`, `locale`, `question`, `as_of_ms`, and `observation`. |
| Observation | `artifact_id`, `raw_sha256`, `evidence_id`, `observed_ms`, `available_ms`. Both archive objects use their SHA-256 file names. Use `null` for absent evidence and a future `available_ms` for a cutoff rejection case. |
| Gold | `version` = `native-spot-holdout-gold-v1`, `challenge_sha256`, and `cases` with `case_id`, `as_of_ms`, `expected_market_state`, `expected_action`, `raw_sha256`, and `finance_case`. Use the corresponding raw hash or `null` for absent evidence. |
| Finance case | Existing `finance_benchmark.py` shape in the `CRYPTO` domain. For observed or historical evidence, label close, 1h/4h/24h returns, 24h low/high, and 24h base volume. Bind each label to the observation `evidence_id` with its own decimal tolerance and unit from `MARKET_UNITS`. For other evidence states, set `finance_case` to `null`. |

```bash
export PYTHONPATH=services/veto_research
python -m veto_research.native_holdout run \
  --challenges /evaluation/challenges.json --challenges-sha256 "$CHALLENGE_SHA" \
  --objects /evaluation/objects --revision "$(git rev-parse HEAD)" \
  --output /evaluation/native-submission.json

python -m veto_research.native_holdout score \
  --submission /evaluation/native-submission.json --submission-sha256 "$SUBMISSION_SHA" \
  --gold /evaluator/gold.json --gold-sha256 "$GOLD_SHA" \
  --output /evaluator/native-score.json
```

Use `--train-source-hashes` and `--train-source-hashes-sha256` with a pinned JSON array when the evaluator has a known training source inventory. Scoring checks raw asset and evidence identities for overlap. A score covers structured figures, source identity, market state and research action. Independent review still has to establish source rights, label quality, evaluator separation and the limits of the training inventory.
