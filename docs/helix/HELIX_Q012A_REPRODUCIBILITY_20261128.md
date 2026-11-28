# Q-012A — reproducibility runner
Parent f99525a3db2536be6c4ec3f17bb217f27dbba9d5. Run from repo root with Node 22:
```sh
node --test research/helix/q012a/verify.test.mjs
node research/helix/q012a/verify.mjs
```
Six native Q011 test commands plus five replay comparisons. Exact deep equality of B-E result arrays and F audit fields (excluding metadata/check records). B/C existing runners also verify source SHA256 via Q005. Child failures, invalid JSON, mismatch and timeouts fail closed; report all 11 checks and nonzero exit if any fail. No dependency install or workflow changes. Local native Node v22.16.0 verified 10/10 new runner unit tests with mocked process/read calls, not the actual Q011 suite. Local checkout unavailable: git ls-remote failed DNS resolution for github.com. Connected GitHub confirmed six tests, five runners and five evidence files exist at pinned parent. Actual 11-check run pending in a checked-out repository; raw hash replay and independent validation not claimed. No runtime or trading authority.