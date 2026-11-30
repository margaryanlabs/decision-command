# EYE-012.3B — capture gap safety

SSR QA rechecked: free service srv-dc1rki56e07s73e6h8b0 still on feat/veto-eye-market-pulse-evidence-20261123, live commit e0eaee0e188af7c5ece9100758f4646931cb3c4b. No redeploy or configuration changes. Existing connector does not expose service branch update.

Pre-activation correction: the bounded world archive tracks successful and rejected collection attempts separately (256 attempt receipts). Existing official loader records rejected captures, including all-source failures, without retaining invalid snapshots. Warning comparison requires the last two actual attempts at the cutoff to match the last two admitted snapshots. Failed latest attempt or gap suppresses old/new alerts until two comparable successful collections. Replay and history retain only admitted data. A gap does not establish a retraction or new event. Attempt history is process-local; eviction can cause conservative abstention. Narrative failure gap handling and durable storage are separate unresolved tasks.

Two regression fixtures added; not executed in this tranche. Full typecheck, build and real source acceptance remain pending. Existing 89 fixture passes refer to earlier baseline; modified world warning path must be re-tested. No production, new services, CI or billing changes.
