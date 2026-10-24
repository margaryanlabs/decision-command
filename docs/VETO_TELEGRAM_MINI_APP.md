# VETO ONE — Telegram Mini App / code-only foundation

**Implementation branch:** feat/veto-one-telegram-miniapp-20261024
**Status:** Code and internal QA only. No bot configured, no deployment, no Stars checkout, no external trading, no production certification.

## Product boundary

This is a focused, mobile-first entry point in the existing Decision Command repository, not a second VETO backend. Public route: `/telegram`. Other VETO routes are unchanged.

- **VETO CHECK** is working: anonymous client-side, deterministic `tradeRiskPreview` from `src/domain/veto-trade-risk-preview.ts`. It accepts manual hypothetical long/short price, stop, optional target, notional, optional capital, risk cap and assumed fees. It displays stop distance, estimated stop loss, account risk, risk/reward and explicit safety notes.
- **Share** opens Telegram's normal user-initiated share composer (or browser fallback). It shares a summary WITHOUT entered notional, capital, exchange keys or personal identity; it does not claim verified performance.
- **Telegram identity**: script loads on the client (safe browser preview works too). `POST /api/telegram/session` validates Telegram `initData` server-side using HMAC SHA-256, rejects duplicate fields and stale/future auth and returns a boolean proof only. No user record, session, entitlements or permissions are granted.
- **Pulse** is an honest disconnected state, **Verified** is clearly marked not launched, **Profile** shows what is and is not connected. No synthetic market numbers or fictitious creator leaderboards.
- English code / Russian MVP copy; localization and accessibility polish are next phases.

## Server environment for later Telegram test

Set `VETO_TELEGRAM_BOT_TOKEN` **server-side only**, never `VITE_*`. Do not configure bot menus/webhooks or paste tokens into the repo. Token is not required for browser-only risk preview. Without the token, endpoint returns `503 BOT_NOT_CONFIGURED` and Mini App remains guest-only.

Launch configured through BotFather only when approved separately. Use exact HTTPS origin of the deployed Mini App and Telegram's normal Mini App configuration. This branch does not deploy or change your current bots.

## Telegram policy and crypto separation

As of 2026-10-24, Telegram Bot Developer Terms section 7 restricts Mini App cryptocurrency functionality and promotion of non-TON cryptoassets and non-compliant external destinations. Therefore:

- **Do not surface BTC/ETH/CEX discovery, non-TON tokens, exchange links, wallet connections, trade calls, Binance/Bybit signals or funnels to those products on this Mini App.**
- VETO ONE launch slice is asset-agnostic risk arithmetic from user-entered numbers, with no market-feed integration or exchange links.
- Main independent VETO website retains research and instruments. **Do not add shortcuts from this Telegram Mini App to crypto-promotion pages** without a policy/legal review.
- A separate ordinary Telegram bot's status does not automatically exempt its Mini App.
- References: https://telegram.org/tos/bot-developers ; https://core.telegram.org/bots/blockchain-guidelines ; https://core.telegram.org/bots/webapps .

## Verification and release gates (not performed automatically)

```sh
node --experimental-strip-types --test tests/veto-one-miniapp.test.mjs
node scripts/generate-route-tree.mjs
npm run typecheck
npm run build
```

Prior to an approved future release: confirm HTTPS, mobile screen/safe area/keyboard, Telegram real signed initData, service secret availability, accessibility, legal marketing claims, service quotas, verified evidence freshness, bot button, and that web auth/billing entitlements are separate. All checks should pass in a controlled environment.

## Deliberately not built in this code-only phase

1. **VETO VERIFIED**: needs server-side append-only records, creator authentication and ownership, uniqueness/idempotency, tamper-resistant signed receipts, immutable publication time, complete win/loss accounting, fees/slippage, independent outcome resolution, public audit, moderation and anti-gaming rules. No fake badges or retrospective verification.
2. **VETO PULSE**: needs genuinely fresh, licensed, Telegram-compliant source-backed observations, availability/expiration handling and consented alert delivery. No live badge if pipeline is degraded.
3. **Stars / referrals**: server-owned invoice lifecycle, Telegram payment verification, refunds/chargebacks, bot permissions, anti-fraud ledger, referral attribution and verified entitlements. No client-only paywall.
4. **Personal Decision Memory, Paper Arena, Copilot**: require proper user binding, scoped storage/RLS, privacy consent, retention controls and separate policy review.
5. **Telegram auth vs VETO web**: Telegram identity is NOT proof of ownership of an existing Supabase/VETO account. Future account linking must involve authenticated proof on both sides.

Security posture: fails closed, read-only, and no private account data or trading operations from Mini App.
