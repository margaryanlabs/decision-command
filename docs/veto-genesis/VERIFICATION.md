# Genesis, Synapse and HELIX candidate verification

Local acceptance for the candidate assembled from #853 and #854.

| Check | Result |
|---|---|
| Charts and Mainnet contracts | 148 passed. Includes recovery, vault, Spot automation and perpetual fixtures. |
| HELIX regression | 122 passed. Includes Paper ledger integrity, risk budgets and Q-002 contracts. |
| Charts UX and integration | 191 and 107 passed in their respective regression suites. |
| Exchange PostgreSQL | 141 passed. Includes consent revocation, dispatch idempotency, account scoping and a simulated lost acknowledgment followed by recovery without a second exchange POST. |
| Independent Genesis PostgreSQL, data and API | 11 passed. Includes the queue and evidence round trip, restore, role-level isolation, UTF-8, network-isolated provider fixtures, checksum validation and offline training. |
| Synapse SSR gateway contract | 5 passed. Includes verified operator identity, private Render addressing, owner-scoped Paper evidence and a separate HELIX recovery authority. |
| Charts TypeScript and Nitro SSR candidate | Both TypeScript targets, fixture-configured Nitro build, Workspace SSR and HTTP 401 on unauthenticated gateway passed locally. |
| Chromium | The fixture suite is included. Chromium could not launch locally because the executor denied creation of its Unix socket. Visual acceptance is pending on a runner with browser support. |
| Hosted services | Render plan and current SHA were read. Actual candidate private network, production Auth/env, hosted migrations, R2 and hosted LLM are pending. No candidate deployment or real exchange order was used for local QA. The current production function catalog still lacks the reviewed Spot authorization RPCs. |

## Binance 2025 reproduction

Re-ran the existing Q-002 script with the recorded BTCUSDT and ETHUSDT USD-M history, covering 4,380 closed 4h bars and 2,190 funding settlements. The data was already known to the development team. It is a reproduction dataset and does not qualify as independent scientific evidence. The original Q-002 outcomes remain available in its separate report.

The new fixed WAIT protocol ran separately on those same archived datasets. Its closing window produced a paired mean difference of approximately +4.68 bps per opportunity on BTC and −1.53 bps on ETH at the base expense assumption. The offline model trained on earlier observations. The BTC challenger Brier score of about 0.22056 was close to the 0.22069 constant baseline. ETH was about 0.22905 against 0.22845. These are historical diagnostics on a known dataset. They do not qualify either challenger for promotion.

The source snapshot, trained weights, results, protocol and build revision are distinct artifacts. Live strategy certification remains false. An independent forward cohort, venue-backed exit and recovery acceptance, and a separate release decision are still required.

Independently downloaded the official Binance BTCUSDT Spot January 2025 4h ZIP and companion checksum. The importer verified the checksum and parsed 186 contiguous candles, then wrote a hash-verified Parquet snapshot. Archive SHA-256 a410122c029a07931b639bcd96a304ea81904ab4dfcf2d88c016158190102520.
