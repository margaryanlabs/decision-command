# VETO Intelligence on Telegram

The Mini App lives at [vetointelligence.com/telegram](https://vetointelligence.com/telegram). The official bot is [@vetointelligence_bot](https://t.me/vetointelligence_bot). [Direct launch](https://t.me/vetointelligence_bot?startapp) requires a configured Main Mini App in BotFather.

## Integration

| Component | Delivery |
| --- | --- |
| Bot | Telegram webhook, RU/EN command menu, private account linking, read-only HELIX Paper, support and Stars payment help |
| Mini App | Overview, TON market chart, HELIX Paper, verified decision receipts, reports, notification preferences, TON wallet, membership, Ask VETO and account connection |
| Account authority | Replay-protected Telegram initData, short-lived single-use link approval in existing Charts Auth, independent confirmation in Telegram, session revocation |
| HELIX | Owner-filtered Paper ledger and receipt hooks. Alerts include start, pause, risk halt, opening and closing simulated positions, WAIT and declined entries |
| Ask VETO | Existing VETO Assist articles and owner-scoped Paper and membership data. Synapse retains its private operator access controls |
| TON | Official TON Connect, domain-bound proof and one-time nonce, live TON Center getters, balance, recent hashes, disconnect |
| Stars | PLUS and PRO recurring invoice creation, pre-checkout validation, receipts, renewals, cancellation, refunds, shared Charts access checks and web billing status |
| Channel | Existing channel discovery, owner-only drafts and approval, sourced TON draft generation, scheduling, publication receipts and failure history |
| Worker | Bounded Nitro timer on existing Render web service, Charts-only Postgres queue with exclusive claim, expiry, retries, group limits and ambiguous delivery handling |

Commands in private chat are `/start`, `/app`, `/status`, `/portfolio`, `/positions`, `/decisions`, `/risk`, `/alerts`, `/report`, `/account`, `/help` and `/paysupport`. Use `/report weekly` for the 7-day view. Scheduled 09:00 reports follow the user's stored time zone and opt-in. A server receipt is required for Paper alerts. Example format using fictional formatting only:

```
Paper · BTC · WAIT
Status · RUNNING
Reason · PRICE_STALE
Importance · informational
HELIX Paper Ledger · <observed UTC timestamp>
Open the event details in VETO.
```

The Telegram companion limits cryptocurrency functionality to TON Connect, TON market observations and read-only Paper context. CEX connectivity and real order authority stay outside the companion. Live execution events, a broad market radar, standalone Strategy Lab, customer Synapse, funding attribution and period max drawdown require additional integration and verification. Multi-category report generation and channel audience analytics are follow-up work. Channel publication records currently show Telegram message IDs and delivery outcomes.

## Rendering and activation

Use the existing `veto-charts-live` service on Render LABS. The application uses the existing verified Charts Supabase project exclusively. Apply `supabase/charts-migrations/20261121010000_vc_telegram.sql` to a Charts-compatible test database before a production migration. Validate `vc_telegram_install_paper_hooks()` against the hosted Paper tables and permissions before enabling Paper delivery. Build and run `npm run test:telegram` and the existing Charts release suite. Check the latest release branch and currently live Render deployment before integrating. Keep the prior live deploy ID available for rollback.

| Server setting | Use |
| --- | --- |
| `VETO_TELEGRAM_BOT_TOKEN` | Existing BotFather token through Render secret environment variables |
| `VETO_TELEGRAM_WEBHOOK_SECRET` | Separate randomly generated 32+ character secret |
| `VETO_TELEGRAM_ENABLED` | Enables Telegram API routes after the Charts-only migration |
| `VETO_TELEGRAM_QUEUE` | Runs the Telegram queue on the existing web service |
| `VETO_TELEGRAM_AUTO_CONFIGURE` | On the exact production Render service, verifies the live route and Charts queue before configuring the official bot |
| `VETO_TELEGRAM_EDITOR_IDS` | Comma-separated verified Charts owner UUIDs with editorial authority |
| `VETO_TELEGRAM_TON` | Opens read-only TON Connect when wallet test acceptance is complete |
| `VETO_TELEGRAM_TON_TESTNET` | Permits Toncenter testnet with a separate test fixture |
| `VETO_TELEGRAM_TON_MAINNET_KEY`, `VETO_TELEGRAM_TON_TESTNET_KEY` | Optional Toncenter limits per network |
| `VETO_TELEGRAM_BOT_TEST`, `VETO_TELEGRAM_TEST_USERNAME` | Isolated Telegram test environment on a dedicated QA copy |
| `VETO_TELEGRAM_STARS_CHECKOUT` | Opens creation of recurring Stars invoices after pricing and payment acceptance |
| `VETO_TELEGRAM_STARS_ENTITLEMENTS` | Includes verified main Stars receipts in existing Charts entitlement reads |
| `VETO_TELEGRAM_STARS_PLUS`, `VETO_TELEGRAM_STARS_PRO` | Owner-approved integer XTR prices |
| `VETO_TELEGRAM_CHANNEL_ID` | Numeric ID from the confirmed existing channel |
| `VETO_TELEGRAM_CHANNEL_PUBLISH` | Publication release switch. Keep false until the owner confirms the channel and approves the post |

With automatic configuration enabled, the web service sets the bilingual commands and chat menu after the live Mini App and signed webhook probe pass. Look for `BOT_WEBHOOK_VERIFIED` in Render logs. The setup verifies @vetointelligence_bot via `getMe`, refuses to replace a webhook at a different endpoint and preserves pending updates.

`node scripts/veto-telegram-configure.mjs status` checks the bot, webhook and configured channel from a protected execution environment. `node scripts/veto-telegram-configure.mjs activate` performs manual configuration. For a test bot, provide a separate HTTPS `VETO_TELEGRAM_TEST_ORIGIN` and use Charts QA storage. BotFather manages Main Mini App and profile media separately. The chat menu and the button under `/start` open the app directly. To enable the profile launch and `?startapp` links, configure **Main Mini App** under the existing bot in **My Bots** and set its URL to `https://vetointelligence.com/telegram`.

Rollback begins by pausing channel delivery and new checkout. Disable the Telegram queue and endpoints if a fault persists. Restore the prior Render deployment only while there are no purchased Stars rights to preserve, or retain a Charts entitlement reader with Stars support. Backward-compatible Telegram tables and receipts stay available for reconciliation. Do not clear the production webhook's pending updates.

If a trigger causes a production regression, remove its attachment in Charts using `DROP TRIGGER IF EXISTS vc_telegram_checkout_guard ON public.vc_billing_orders`, `DROP TRIGGER IF EXISTS vc_telegram_paper_status ON public.vc_helix_paper_runs` or `DROP TRIGGER IF EXISTS vc_telegram_paper_tick ON public.vc_helix_paper_ticks`. This preserves the existing tables and Telegram receipts. Reinstall the Paper hooks with `select public.vc_telegram_install_paper_hooks()` after verifying compatibility.

## Stars economics

Telegram documents a developer reward equivalent of USD 0.013 per Star at its published terms. The actual customer price varies by purchase method and geography. As provisional 30-day prices, 1,500 XTR Plus and 3,900 XTR Pro correspond to modeled gross reward equivalents of USD 19.50 and USD 50.70 under that published amount. Model actual payouts and overhead before owner approval. Test and production receipts have separate authority. Research and HELIX Private retain their product acceptance gates.

[Telegram Stars payments](https://core.telegram.org/bots/payments-stars) · [Developer terms](https://telegram.org/tos/bot-developers) · [Blockchain guidelines](https://core.telegram.org/bots/blockchain-guidelines)

## Existing channel on Android

1. With the Telegram account that owns the channel, open [Add the existing VETO bot](https://t.me/vetointelligence_bot?startchannel&admin=post_messages). The link opens Telegram's channel picker. Select the existing **VETO Intelligence** channel.
2. Confirm **Post Messages**. Leave administrative invitations, deletion, editing others' posts, account management and channel appearance permissions off.
3. If editing manually, open the channel profile, tap the pencil, select **Administrators**, then **Add Administrator**. If search fails, use the direct link in step 1. The channel picker requires an account allowed to appoint admins.
4. Open the [editorial dashboard](https://vetointelligence.com/telegram?view=operator) when the webhook is configured. An incoming bot membership update supplies the actual channel ID and public username. Confirm the entry against the existing channel before configuring the numeric ID.

The owner can set the existing VETO logo and description, pin the welcome post and configure reactions, polls and optional discussion in Telegram. Boost-level features include channel profile accents, wallpapers and channel Stories. Stories also depend on Premium and the appropriate channel privileges. The publisher needs only posting permission. [Telegram channel links](https://core.telegram.org/api/links#bot-links) · [Channel appearance and boosts](https://core.telegram.org/api/boost)

## English channel copy

| Use | Draft |
| --- | --- |
| Description | Market structure, risk and quantitative research from VETO Intelligence. Evidence, timestamps and methodology for every market briefing. |
| Pinned welcome | Welcome to VETO Intelligence. We publish market structure, risk research and product updates. Our briefings identify the source, observation time and conditions that would change the interpretation. Use the category tags to follow the topics you care about. |
| VETO Charts | VETO Charts brings market observations, decision evidence and risk controls into one workspace. We share how a decision was formed, what could invalidate it and how outcomes are measured. |
| HELIX Private | HELIX Private is our strategy research and risk workspace. Public updates explain methodology and verified Paper observations. A simulation is labeled Paper and includes its underlying assumptions. |
| Our mission | We build tools that help people verify what they know before making a market decision. We publish observations with evidence, identify limitations and evaluate outcomes over time. |

- **Market Briefing** uses an as-of time, verified market observations, source links and implications subject to evidence. Tag `#market_briefing`.
- **Research Insight** uses a question, methodology, sample, finding, limitations and public sources. Tag `#quantitative`.
- **Product Update** uses a release date, user-visible change, availability and relevant help reference. Tag `#product`.

Drafts and preview are available before enabling the publisher. Only owner-approved posts can enter the queue. Unknown delivery is held for operator review to prevent duplicate posts.

## Super App 2.0

The mobile dock opens Home, Markets, HELIX, Wallet and Account. Decision Memory, Evidence Passport, Ask VETO, Membership and Notifications open from the workspace. A guest can view public TON markets. Charts account linking retains the existing one-time approval flow. The bot preserves direct Mini App destinations such as `?view=decisions` and accepts a decision receipt as `decision_<sha256>` in a Telegram start parameter.

The Markets surface uses the same VETO Charts candlestick renderer and closed-bar analysis as the terminal. GeckoTerminal provides USD candles and turnover for the selected TON pool. The instrument selector identifies the underlying pool pair. The USD pool price and OHLCV are separate dated observations from that pool. AMM pool prices do not provide a centralized order-book midpoint. The frontend marks delayed observations, hides expired forming bars and retains the last valid history through a temporary outage. The Telegram surface uses TON-network pools and keeps the HELIX ledger read-only. It offers no exchange-account links, payment redirects or order entry.

Before deploying this UI, apply `20261121062000_vc_telegram_inbox_read.sql` to the existing Charts project. It adds a nullable last-read watermark to existing Telegram identities. The existing deployment can be restored without reverting the additive column. The inbox shows recent HELIX Paper ledger events. It does not certify whether a private Telegram message was read. It uses the existing notification preferences and delivery queue.

Use `VETO_TELEGRAM_SCREENSHOTS=/absolute/path node scripts/veto-telegram-browser-smoke.mjs` from a built candidate to verify the main screens and capture screenshots. The browser suite uses real market endpoints and an empty layout session for private screens. Native acceptance still requires a signed-in Telegram client, the official bot and a linked Charts account. Wallet linking and public Stars checkout use their separate release switches. Confirm wallet pairing and the Telegram Stars test transaction in their authorized environments before enabling the production switches.
