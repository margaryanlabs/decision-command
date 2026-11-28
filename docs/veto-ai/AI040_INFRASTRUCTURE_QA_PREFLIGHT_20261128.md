# AI-040 infrastructure unblock — 2026-11-28

Read-only discovery of existing Render LABS QA resources; no service mutations or deployments. Exact detached parent ea7b376aa01941345040aced5d6b27da66ec0205; original AI PR #964 head fd1d464b90de659d7fdaecb5534a83bf619a5769, root PR #923 still nonmergeable. Latest Actions runs on #964 head: 46150364211 and 46150357465 both startup_failure. Root cause not established; billing/Actions untouched.

Local preflight: Node 22.16.0, npm 10.9.2, Python 3.13.5; duckdb and psycopg missing; no DNS result for github.com, api.github.com, registry.npmjs.org or pypi.org. GitHub connector can fetch text, not a binary repository archive. No full checkout or dependency installation.

Existing Render LABS (My Workspace) resources, autoDeploy off, last live builds Nov 23:
- veto-ai-model-lab-node-qa-20261123, srv-dc1sdbt6e07s73e8nh1g: static, starter build plan; commit 52b03d19232164ec618268eb3bd502d99ee868da. Existing npm install, route generation, typecheck, charts typecheck and Vite build.
- veto-ai-macro-fx-rates-p3-qa-20261123, srv-dc1t4kks728c73dcoc40: free web service, starter build plan; commit 1d3dc0a8d4f7f85c67c9c3b54d40240a60c1aa98. Existing Python requirements and compile/test build. Start command serves docs publicly, so no private evidence or credentials may be placed there.
- veto-ai-synapse-browser-gate-20261123, srv-dc1sgut6e07s73e91gdg: static, starter build plan; commit 4a61dc4d399413555c68ecb89f7c95f23d938726. Existing SSR + Playwright build harness, not validated for current workspace.
- veto-ai-model-lab-python-qa-20261123, srv-dc1scfifngtc738hgfqg: free web service, starter build plan; commit 52b03d19232164ec618268eb3bd502d99ee868da. Alternative to P3 QA; no duplicate service needed.

Recommended first two builds: existing Node QA and P3 Python QA, only after owner approves build-minute consumption and the exact nonproduction review ref. No promise of zero billing: free runtime plan does not establish remaining build minutes or cost. Confirm actual available quota, isolated environment, branch triggers, required runtimes and safe publish/start paths before invoking. Python gate also requires Node 22+ for cross-language wire tests. Do not attach to production, existing research worker, private API, or Chart/HELIX services. Browser acceptance remains separate pending gate.

Added run_rc_offline_gate.sh: exact checkout SHA argument, separate Node/Python gates, stop on error, check suite existence, limited child process environment. Dependencies must be installed in an approved disposable environment with no production credentials and provider egress blocked; script does not itself enforce network isolation, clean working tree or install dependencies. Script's own Git blob b8e2c74178b81d278d7baaeee563c9a12e1afc7f verified. Local bash syntax check PASS; 5/5 mock runner scenarios passed (Node sequence, Python sequence with 17 named suites, wrong SHA, typecheck failure, missing suite). Mock asserts a fixture gateway token is not inherited by subprocesses. No product tests or builds run in this step.

HOLD: no branch refs changed; no Render build/deploy, resource creation, workflow, billing, migration, production or feature flag changes. The next action requires a full isolated checkout or approval to use existing Render QA build resources.
