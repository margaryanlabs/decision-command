# EYE-012.1 — System integration gate

Baseline bf81da3b15a1f1424a05eb7d594e7f102bd64825. Local Node v22.16.0 executed 29/29 existing fixtures (5 replay, 6 narrative evolution, 6 information divergence, 7 scenario, 5 warning center). All 11 corresponding local file blob hashes match the baseline GitHub tree. This covers five test files only, not the 41-file EYE test suite. Full Git checkout failed in local runtime because github.com cannot resolve; connector reads remain available. Existing package scripts test:eye-intelligence and qa:eye-command-center already cover the intended suite and build/browser sequence. Do not create another pipeline.

## Capture integrity correction
Export the existing observation validator and require every server capture record to pass it before deduplication. A valid ID cannot mask an invalid duplicate. Reject null/malformed event and feed entries safely in capture and history. Existing identical valid records still collapse in history. Two regression fixtures added; not executed in this tranche. No assertion of full typecheck or runtime success.

## Integration lineage
PR #969 remained draft, mergeable=false, dirty. Compare API for base 532e6702b924685afef4624a06d245dc5c4999f9 vs baseline reported ahead=85, behind=0, 93 changed paths, inconsistent with mergeability. Do not override or auto-merge based on this contradictory evidence. Recheck actual head/base and inspect shared changes before any release integration. No changes to production, billing, other branches, GitHub Actions or paid resources.

Remaining gates: full exact-checkout unit suite, full typecheck and Vite build, runtime source capture, browser QA, durable retention and source rights. Scientific acceptance and commercial readiness remain unproven.
