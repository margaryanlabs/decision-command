# Financial Frontier E3 — reproducibility runbook

## Current CI blocker (2026-10-10)

GitHub Actions run `38048069622` for commit `efbc20cbcf62d8ce27aee83d510ff654ec8d4664` concluded `startup_failure` with **zero jobs**. This means the E3 test suite did **not** run. A new workflow file does not repair an account-level Actions startup failure. Inspect Actions billing, organization policy, runner availability, and workflow permissions in GitHub UI. Do not claim green CI until a job produces logs and exits 0.

## Run locally without third-party Python packages

From the repository root:

```bash
python3 --version
python3 -m compileall -q research/financial_frontier_lab tests
python3 -m unittest discover -s tests -p 'test_financial_frontier_e3_*.py' -v
```

These commands require Python 3.11 or newer. Preserve the complete stdout/stderr, Python version, commit SHA and exit code as reproducibility evidence. A compilation pass is not a unit-test pass.

## Minimal evidence requirements

1. Record the exact commit SHA and source hashes before execution.
2. Run all synthetic tests; fix failures in this PR, without editing production paths.
3. Run the synthetic end-to-end fixture, confirming publication remains blocked.
4. For real data, obtain a legally usable L2 archive with explicit license, source and exchange-specific continuity semantics.
5. Freeze hypothesis, baseline, block length and evaluation splits *before* opening the OOS set.
6. Archive the registration and ledger head outside the experimenter's control.
7. Report negative results and failed baselines, not only successes.

## Claim boundary

Synthetic fixtures verify engineering behavior only. They do not establish data provenance, empirical predictive performance, independence, statistical significance or a scientific discovery. No live trading or deployment is authorized by this runbook.
