# CORE / Native / Hybrid contract reconciliation — 2026-12-04

Status: source rehearsal only; release HOLD. Global head c894ad982f50c36473bcf8fe4f43aa725afbe17d.
Frozen Native #1058 8e289caa8ac0cbc039b4bd5f02a80308ca42a045; Hybrid #1044 1d7313074a98e9d9f2fc9a2e2ca06ecaf79eb510 (advanced since parallel audit); CORE #1019 a640a6d10fc9099665e8e04a6d3caec1814ecbe0.

## Exact source reconciliation rehearsal

Computed LCS line edits from the actual ancestor and source blobs. Applied each hunk to the Native target in memory only, requiring exactly one match of the unchanged three-line context on both sides (or file boundary). Five of five hunks applied; no repository source files were merged.

| Target | Ancestor blob | Incoming blob | Native blob | Result |
|---|---|---|---|---|
| services/veto_research/veto_research/api.py | 6f3abcac302f9797d3052cfbe1321812ac425b7b | 5c0b50a23719adb146502836b737b76425162ddc | bb29ce1ed3be5586f46374b7d7d3c4b2852637f1 | 3/3, 696 resulting lines |
| services/veto_research/veto_research/contextual_agent.py | 3f5ad2bd83f2e0a4b27c2df368baff3de8ba0f45 | 0298bedd457d0bad9b98f76758f60ebb18657d00 | 444582945d71c3118c345fa14b431c91f765897b | 1/1, 796 resulting lines |
| services/veto_research/tests/test_contextual_agent.py | 15e840d84f99070b7118f7bf60a6adedddf1ca15 | 653c74785f3c168a1aa04158d3bdb65bb6b4121f | e49333a8c9113c57863e217fe8653f3cc796187d | 1/1, 1165 resulting lines |

API common ancestor 1ea382c57a163847e753d213e43e9aa6c2538ca1. CORE actual merge base ac12aaa6b051aaecb8b6f0a7c305a35a9971e833. Seven source presence checks passed in the rehearsed API: Native macro plan, volatility plan, actor-bound unified-turn endpoint, default-off flag, explicit storage consent with IDs, strict_latest reservation, external_planner=False. These are static checks, not route execution or authorization tests. CORE historical module and its dedicated tests still require inclusion and execution.

## Contract boundary findings

Native and Hybrid dialogue.validate_reply have identical function bodies at inspected blobs. The validator checks version, WAIT, no authority, RULE_BASED, zero LLM calls, no quality claim, nonempty answer, list evidence and 500k serialized-byte cap; it returns the original dictionary. Thus additional Native proof fields are not removed by this validator. This does not prove all evidence payloads are valid or that Web decoding preserves every field.

### Open defect: inconsistent missing-evidence classification
Both unified_dialogue.dispatch_turn and unified_runtime.persistent_turn classify UNAVAILABLE only if evidence is nonempty and every payload state equals exactly UNAVAILABLE. A list containing only NO_VERIFIED_OBSERVATION, NO_MEMORY, NO_MACRO_CONTEXT, NO_CURRENT_MACRO_CONTEXT, NOT_CONFIGURED, NO_WATCHES or NO_MICROSTRUCTURE becomes PARTIAL, as does an empty list. Native Web decodeReply recognizes these missing-state codes and rejects empty evidence. This is a source-level counterexample to a consistent end-to-end contract; no claim of runtime reproduction.

Proposed correction in Hybrid-owned code: one shared classifier with explicit allowed state set, missing-only => UNAVAILABLE, observed/historical => PARTIAL (never full confidence), invalid/unknown/empty evidence rejected; preserve identical validation for persistent and stateless paths. Before implementation verify actual emitted Native states and distinguish historical-stale from current observations. No new authority or external inference.

### Required integrated acceptance
- Matrix: observed, historical-only, each missing state, mixed, unknown, duplicate tool, empty list; verify server validator, stateless and stored UHI, Web decoder and Mobile consumer agree.
- Verify ECB FX conversion and CPI comparison receipts survive dispatch and archived response recovery unchanged, with exact actor identity and no cross-account access.
- Exercise flag off, storage consent false, missing IDs, duplicate request, revoked/deleted conversation, quota denial and external call count zero.
- Verify CORE source publication vs local acquisition and cutoff -1/0/+1 ms with Native archive proof.
- Run Python import/compile and actual tests of the combined source and its dependencies; then Web/Mobile contract and exact SHA QA. No native test execution performed by this rehearsal.
- Re-read active PR heads before applying anything; do not overwrite departmental branches or enable features/migrations.

No source integration, deployment, new resource or spend in this audit. Keep original departments intact.
