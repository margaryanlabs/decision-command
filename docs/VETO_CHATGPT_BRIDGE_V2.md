# VETO ↔ ChatGPT V2, temporary zero-model-API bridge

This is a **manual, user-mediated handoff**, NOT an embedded OpenAI model or a connection to a ChatGPT account. The VETO app continues to provide grounded deterministic answers on available evidence. A user can explicitly copy the VETO **public projection** packet, open ChatGPT, paste the packet and ask for a scenario analysis; then optionally paste the resulting external analysis back into the current VETO chat session as **unverified external text**.

**Privacy and authority:** export is fixed to an allowlist of public asset symbols and numeric decision fields; stale (>45s), future, invalid states fail closed. No portfolio positions, PnL, user identity, API keys, credentials, account ledger or trades are transferred by the app. User question input is intentionally included by the explicit action, so users must not paste secrets into their question. ChatGPT replies cannot create BUY/SELL signals in VETO, move capital, place orders, approve research candidates, change risk gates, or become verified evidence. Pasting back text is per-page-session, not persisted.

**Why manual:** ChatGPT subscription/Plus does not grant an OpenAI developer model API key, nor an allowed silent ChatGPT-to-VETO embedding. A real two-way connector requires a public read-only interface plus user-installed ChatGPT app/action with an explicit authorization and review process. Do not imitate model calls with browser session cookies or undocumented endpoints.

**Source incidents:** PostgREST SQLSTATE 57014, HTTP 500 (issue #542) reflect production database resource contention and are separate from LLM billing. The public browser source client has a shared 3-request concurrency ceiling, abort-aware queue and cooldown (8–60s) for overloaded responses, reducing frontend amplification. This does not eliminate heavy database worker jobs and is not a guarantee of source availability. Existing freshness/risk checks remain fail-closed.

### Acceptance
- User taps Copy Public Packet; inspect clipboard: strict public allowlist with source UTC, explicit no-trade marker.
- Mobile returns from ChatGPT and pastes external text; it is clearly labelled user-pasted, unverified and never appears as VETO verified answer.
- Circuit breaker aborts queued requests and blocks new requests after 5xx/429; no fabricated fallback to synthetic market data.
- Vercel typecheck + tests + preview READY, then main release and anonymous/mobile screenshot check before marking incident resolved.
