# EYE-012.2 — targeted regression acceptance

Tested baseline 2443817ed082f8759987f6fe28b21a94dc9df723 with Node v22.16.0 and --experimental-strip-types. Locally reconstructed exact repository blobs, not stubs; all 21 source/test blobs matched GitHub tree SHA-1. Three separate test invocations: world archive 47/47, narrative/command-center 17/17, scenario 7/7. Total 71/71 distinct tests across 11 of the 41 EYE test files. No skipped, failed, or cancelled tests. In particular, the two capture-integrity regressions from EYE-012.1 passed.

| Test file | Pass |
|---|---:|
| veto-eye-cross-source-identity | 7 |
| veto-eye-early-warning | 7 |
| veto-eye-event-capture | 8 |
| veto-eye-event-history | 6 |
| veto-eye-event-replay | 5 |
| veto-eye-event-revisions | 7 |
| veto-eye-historical-events | 7 |
| veto-eye-information-divergence | 6 |
| veto-eye-narrative-evolution | 6 |
| veto-eye-warning-center | 5 |
| veto-eye-scenario-intelligence | 7 |

## Boundaries
This is partial regression acceptance, not a full checkout, typecheck, build, live-source activation, scientific validation or commercial acceptance. 30 EYE test files remain outside this verification, including narrative tracker, risk transmission and opportunity radar. Full repository checkout remains unavailable in local runtime; no CI/billing changes or deployment. Next: complete remaining new-module fixture coverage and then source activation, subject to runtime access. Do not promote this branch automatically.

## Verified blob manifest
- 6eb73f19b66ab0cd6cc9863a36a0528d76fdc321  src/domain/eye-early-warning.ts
- 22e1dcf5e4674be4a25f0ad1d603d46478774dc1  src/domain/eye-event-capture.server.ts
- adef370f33bee15a4e42720e17669036165c8a3b  src/domain/eye-event-history.ts
- 83f8b368b4ea5ef977d78d4feea0501ec2d51462  src/domain/eye-event-replay.ts
- a2f9e6e811853017d705f656ce29437e6259d393  src/domain/world-event-sources.ts
- ab976272619e8fb000739b21c7e1e13ce193dd06  tests/veto-eye-cross-source-identity.test.mjs
- 6440a43758f11c8ab2f839e45ff259dd809ced45  tests/veto-eye-early-warning.test.mjs
- 7402427e0df00323936faa31908a737adcce44b7  tests/veto-eye-event-capture.test.mjs
- aa77db6d273783b9b3d1de03a48e79cd9918b053  tests/veto-eye-event-history.test.mjs
- e599fba75e91110cfc2c21db2a1d0d6e24d98671  tests/veto-eye-event-replay.test.mjs
- 65a844ecea3298ce4d88a6aec9e73ac28b1e4629  tests/veto-eye-event-revisions.test.mjs
- a34093f8259e06e9aec38ded417da7e6294c5b0a  tests/veto-eye-historical-events.test.mjs
- 261be490063d78ac1a27d2565b6452a76db5b19d  src/domain/eye-information-divergence.ts
- 5379538009eded52325697c4ffe4e5faa0253a84  src/domain/eye-narrative-evolution.ts
- 6094870c3cf709733032f4ac4b3d287de9f8beb7  src/domain/eye-warning-center.ts
- b109daf53a1a31cd3b87cb9e565900de26ef0442  tests/veto-eye-information-divergence.test.mjs
- 6addf383487ebb796f38f06fc7049669ee0ded61  tests/veto-eye-narrative-evolution.test.mjs
- 80758631bfedfd5d0bd6bee547efd711ffd96ee8  tests/veto-eye-warning-center.test.mjs
- d9f3e23dcdbb33afb82ebb9df1bbc5921fef7a7b  src/domain/eye-causal-evidence-gate.ts
- 352a0006c01710431371d14b4bf6856e038ff875  src/domain/eye-scenario-intelligence.ts
- 1da774a208cf3c44afc572a10dd59d1e671fceb7  tests/veto-eye-scenario-intelligence.test.mjs
