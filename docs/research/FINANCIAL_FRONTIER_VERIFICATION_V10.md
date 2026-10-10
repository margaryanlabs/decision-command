# FINANCIAL FRONTIER v1.0 — REPRODUCIBLE ENGINE VERIFICATION

**Margaryan Labs / Project Zero / VETO Intelligence**  
**Deployment boundary:** staged GitHub research branch and Vercel preview.  
**Scientific authority:** RESEARCH_ONLY; VETO production admission BLOCKED.

## First remote scientific test execution

Previous versions of Financial Frontier passed only website JavaScript/TypeScript
tests during Vercel preview builds; our isolated Python research engine had not
actually executed in hosted CI because GitHub Actions returned
`startup_failure` *before any jobs started*.

The `package.json` prebuild gate now executes:

```bash
npm run test:frontier-python
# python3 -m unittest discover -s research/financial_frontier_lab/tests -p 'test_*.py' -v
```

This is a real Python scientific-engine test run in the same feature-branch
Vercel build environment, not a fabricated pass badge. The initial execution
identified one faulty test fixture: an escaped literal backslash-n had been
appended to a CSV, invalidating its timestamp parsing before the intended
SHA256 mutation check. Fixed the fixture to append a valid empty line; the
scientific pipeline correctly rejects changes to the source CSV checksum.

The repaired branch's Python suite subsequently reported **50 tests, OK** in a
Vercel preview build (commit `783d79c4d6414363d6f3edbf3c68ac4518a79c0f`).
This does not resolve GitHub Actions, activate a scheduler, prove live network
connectivity, or mean experimental alpha has been discovered.

## Exact deterministic re-execution from archived raw market data

New offline command:

```bash
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  replay-e1a --max-experiments 3
```

Or choose a specific recorded SHA256 experiment:

```bash
python -m research.financial_frontier_lab.cli \
  --home research/financial_frontier_lab/.local \
  replay-e1a --experiment-id <64-character-SHA256-experiment-id>
```

`replay_audit.py` reads SQLite only in `mode=ro`, checks the immutable
experiment's protocol and scientific status, retrieves the SHA256-named private
source dataset at `datasets/<sha256>.csv`, reruns the **exact frozen E1a
algorithm** and compares the complete result's SHA256 and canonical JSON to
the originally stored result. It never modifies VETO production storage or
trades on the outcome.

Outcomes are distinct:

- `EXACT_DETERMINISTIC_LOCAL_REPLAY`: the existing E1a computation yields
  exactly the same report from the archived input (technical reproducibility
  on identical inputs).
- `RAW_SOURCE_MISSING_CANNOT_REPRODUCE`: original raw bars are missing. An
  old report hash alone is insufficient; the system refuses to invent data.
- A corrupted archived CSV, changed experiment payload or altered protocol
  **raises an exception**, preventing a false success claim.

**Scientific meaning:** reproducing the same deterministic program on the
same historical observations is NOT independent replication, confirmation of
model outperformance, statistical novelty or external exchange provenance.
This command's reported `independentReplication` and
`marketSourceAuthenticityVerified` stay **false**, and discoveries remain 0.

## What is still necessary before autonomous scientific operations

- Repair GitHub Actions repository/account startup failure, where even the
  main branch's jobs have been reported with 0 launched runners.
- Review the stacked open research/website PRs and only then integrate into
  VETO main. Preview successes are not production release.
- Implement **durable**, permissioned, nonexpiring encrypted source archive
  storage; GitHub artifacts currently expire after **14 days**.
- Validate exchange source licensing, full L2 event sequence reconstruction,
  preregistered independent holdout periods, multiple-test control, and
  independent venue/date replication. All remain open scientific gates.
- Keep OpenRouter and other paid model use opt-in, with capped budget, and
  maintain a human gate before any research publication.
