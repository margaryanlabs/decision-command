# VETO flagship landing

The public Charts homepage tells a complete product story through a working chart, a historical WAIT case and an editable risk example. Opening the public chart and trying the examples requires no account. The terminal and signed-in workflows use the existing product routes.

## Starting point and parallel work

| Surface | Evidence |
| --- | --- |
| View reviewed before implementation | Charts mode at `https://vetointelligence.com/`, Render LABS service `veto-charts-live`, release `ff63b0028c08ecdfb3a12f4fd24976d52b4d4686` |
| Draft PR target | `release/veto-charts-v134-production-candidate-20261111` at `8c33b8aa6ce663e45c9d464c4b962f135f736969` |
| Production path | Root Charts route, TanStack Start/Nitro on Render LABS. The product shell supplies the shared navigation, footer and localized head. The standalone review route requests its own smaller navigation. |
| #868 and #869 | #868 is merged. #869's head `ff63b002` is already in the release ancestry despite its draft status. |
| Later releases | The base includes the Unified Exchange Hub, email link/code recovery and Google sign-in work. The subsequent landing copy change clarified that HELIX is a separate membership and checkout availability is checked per plan. The candidate implements that behavior using the authoritative billing endpoint. |
| #865, #849, #858, #863 | Reviewed public SEO, prior visual work, HELIX launch caps and the execution branch. Existing SEO catalog and product destinations are reused. No PR branch updates, payment configuration, database migration or changes to the trading engine are part of this delivery. |

## Live landing audit and preservation matrix

Observed in Chromium at desktop 1440 px, mobile 390 px and narrow mobile 344 px. Public screenshots captured before editing.

| Existing element | Observed quality | Decision | Reason |
| --- | --- | --- | --- |
| Shared product bar and Account | Clear product access, compact mobile menu | Keep | One navigation is enough. Keep the same terminal and account destinations. |
| Approved three-sentence hero | Strong positioning, limited description of the immediate action | Enhance | Retain the exact headline and add a concise product description, terminal CTA, HELIX anchor and optional chart entry. |
| SVG V87/V109 replay | Functional chart, candle inspection, timeframes, chapter controls and fullscreen. Large case panel dominates the hero. | Keep and enhance | Use a compact copy above the fold and the full replay below the workflow. Reuse the renderer for actual exchange candles and the archived BTC case. |
| Chart legend and labels | Educational labels are explicit, but several hints compete at narrow widths | Reorganize | Keep source identity and closed-candle time near the market. Put settings and evidence beside the full chart. |
| Observe / challenge / decide / execute / measure | Valid concepts with an interaction that gives little visibility to risk or memory | Enhance | Expose market, evidence, decision, risk, Paper, outcome and memory as individually selectable stages tied to destinations. |
| Terminal capabilities grid | Repetitive descriptions and weak demonstration of actual chart tools | Replace with interaction | Prioritize market selection, timeframe, overlays, a local drawing and the existing evidence controls. |
| Historical BTC WAIT panel | Strongest factual proof, presented as an all-at-once result | Enhance | Let the visitor step through the 12:00, 16:00 and 20:00 UTC closes and the unmet confirmation condition. |
| Paper and HELIX summary | Two similar cards give the two products similar visual weight | Reorganize | Give HELIX its own guided Command Center example and a genuine public workspace image. Move strategy comparison into the Paper section. |
| Risk Firewall link | Useful destination with no homepage experience | Enhance | Reuse shared risk math and expose virtual equity, stop, exposure, leverage and costs as inputs. |
| Eye Lite and ecosystem grid | Well-labeled paths, little context for how the modules connect | Reorganize | Show a selected, timestamped Eye asset and headlines. Connect research, Paper and memory in a workspace selector. |
| Pricing strip | Correct separate membership concept, details buried after ecosystem navigation | Enhance | Show the standard web catalog, renewal terms and per-SKU checkout state. Use the server to route a verified HELIX member. |
| Final conversion and legal links | Clear route to the terminal and sign-up | Keep | Retain the account runtime rules, shared footer and direct public terminal path. |

## Competitive benchmarks

| Reference | Design pattern applied to VETO |
| --- | --- |
| Apple | A clear headline and one prominent product composition before the editorial chapters. [MacBook Pro](https://www.apple.com/macbook-pro/) |
| Linear | Real product UI is part of the hero and conceptual workflows have plainly named states. [Linear](https://linear.app/) |
| Stripe and Vercel | A clear commercial destination and product hierarchy. Each VETO CTA routes to a functional destination or an honest preview. [Stripe](https://stripe.com/) · [Vercel](https://vercel.com/) |
| TradingView, TrendSpider and Koyfin | Immediate chart access, deliberate workflow organization and clear data coverage. VETO shows exactly which markets its homepage preview supports. [TradingView](https://www.tradingview.com/) · [TrendSpider](https://trendspider.com/) · [Koyfin](https://www.koyfin.com/) |
| AlgoVistra and Claude | Present a practical scenario before asking the visitor to infer value from feature names. VETO uses the annotated BTC WAIT case with chronological evidence. [AlgoVistra](https://algovistra.com/) · [Claude](https://claude.com/product/overview) |
| Lusion v3 | Motion can establish tone and guide attention. VETO applies motion to panel changes, confirmed evidence and the HELIX reveal. [Lusion v3 case study](https://rickcreates.com/r/2023-10-02-lusion-v3) |

## Final architecture and interaction storyboard

| Section | Primary interaction, evidence and destination |
| --- | --- |
| 01 Hero | Inspect and expand the compact working chart. Open the terminal or scroll directly to HELIX or the full chart. |
| 02 The VETO Difference | Choose a stage and see the next meaningful action from market data to Decision Memory. |
| 03 VETO Charts | Start with Guided Replay, then try BTC, ETH or SOL on 1H, 4H or 1D Hyperliquid closed candles. Use Clean for candles, Smart for AutoCharts levels and EMA, and Pro for indicators, volume and a local horizontal mark. Replay, archived bars and fetched exchange snapshots are labeled at the source. The card opens the matching market and timeframe. |
| 04 HELIX Private | Move through Observe, Evaluate, Challenge, Govern, Decide and Measure. Open the dated image of the genuine public Paper workspace, or follow the stage into HELIX. Verified members go to the workspace. Public checkout is linked only when the server advertises HELIX. |
| 05 Intelligence in Action | Inspect market context, the first break, the counter-evidence and the final WAIT on the recorded BTC 4H closes. |
| 06 Risk & Execution | Change the hypothetical inputs, see the requested vs. modeled loss and the leverage margin estimate, then open Risk Lab. |
| 07 Strategy & Paper Lab | Select Velocity, Range Break, Mean Return or Guarded Fusion. The optional Public Paper Research row comes from the independent observation feed. It does not represent the selected template's performance. |
| 08 Eye Lite | Select BTC, ETH or SOL for Hyperliquid context, separate observation timestamps, volatility where available and a source-linked headline. Empty and failed sources have explicit states. |
| 09 Connected Ecosystem | Select a workspace from charting through review and follow a link to the existing product. Telegram, Academy and Exchange are related destinations. |
| 10 Proof & Transparency | Open source status, the reproducibility lab or risk disclosures from the relevant evidence line. |
| 11 Pricing / HELIX Membership | Free, Plus, Pro and separate HELIX pricing come from the web commerce catalog. Checkout availability comes from Billing. The page states fixed web terms and manual renewal. |
| 12 Final Conversion | Open Charts without an account, or continue to the account, sign-in or registration path under the current deployment policy. |

## Creative and engineering direction

- Obsidian Black `#0A0A0C`, Burgundy `#681A2B` and White `#F5F5F6` define the page. Dark is the default. The light variant uses the shared appearance preference.
- Editorial headings lead into neutral, small technical labels for time and provenance. Financial red and green appear in chart data and risk outcomes. Shared site navigation keeps global destinations discoverable.
- Native SVG retains fullscreen, selected candle, hover, touch and keyboard navigation. The Compact chart starts with the same normalized sequence fully revealed. The Full replay preserves speed, scrubbing and evidence chapters. Both mount distinct SVG IDs.
- Hyperliquid loading is explicit and dynamically imports the existing chart market adapter. Slow or failed requests are abortable. BTC archive source values are extracted from the existing captured fixture and compared against every original OHLCV row by a regression test.
- The HELIX scene uses real public workspace navigation and a labeled educational WAIT example. Current private journal rows and customer positions stay inside authenticated product routes.
- CSS motion uses transforms and opacity where purposeful, fetches Eye and Paper near the viewport, honors reduced motion, and avoids a heavyweight canvas or animation dependency. Logo and product imagery come from VETO's existing mark, procedural SVG and the public workspace capture.
- The page reuses canonical and RU/EN alternate URLs, structured data and the site's existing social preview. Homepage title and descriptions match the actual experience. Consented CTA events reuse product analytics and send no demo inputs.
- The personal AI example is the historical decision sequence. No public Synapse chat endpoint was established for the landing. The lightweight Eye overview uses market data and publisher links. Geographic event placement and causal reactions were kept out when the public data could not substantiate them.

## Verification and release gate

- **Implemented** — the 12 sections, two chart entry points backed by the existing renderer, market and archive controls, HELIX showcase, risk calculator, Paper research, Eye Lite, product navigation, catalog pricing and localizable metadata.
- **Tested** — TypeScript and Vite production build of the isolated landing bundle. Run `node --test tests/veto-landing-flagship.test.mjs` for the five specific data, math and billing contracts. All five passed. The broader focused comparison returned 74/75. The remaining V91 signup test expects the retired Russian signup slogan and reproduces on the release base, independently of this change. Landing-era regression checks that depended on retired markup were updated to verify equivalent current behaviors.
- **QA verified** — Chromium interactions, keyboard candle navigation, native fullscreen, real ETH 1H exchange data with a rapid BTC-to-ETH switch, archived fallback, Hypothetical Risk changes, Eye and Paper endpoint observations, lazy image, simulation and checkout fixture. The responsive matrix used CSS widths 320, 344, 360, 375, 390, 430, 600, 700, 748, 820, 882, 1024 and 1440 in EN/Dark and RU/Light. The 344, 748 and 882 cases are Fold-style emulations. Accessibility automation covered the public landing.
- **Production verified** — Render LABS released the inspected base. On the production base, anonymous Billing availability returned `ready:false` and an empty SKU list. Public source feeds and product routes were checked read-only. The candidate uses the same server contract.
- **Blocked for release certification** — full-repository Render/Nitro build and deployed-candidate smoke, true authenticated owner/paid HELIX sessions, physical Fold 5, and field Core Web Vitals. The isolated browser QA uses the real landing components and selected public upstream sources. Test commerce fixtures verify the client route branch only. No public AI capability or real trading result is represented as active.

### Performance evidence

The desktop candidate lab run measured LCP 804 ms, CLS 0.0025 and a maximum observed interaction duration of 72 ms. The before-production capture measured LCP 4.88 s at 1440 and 7.76 s at 390 over the test proxy. The candidate was served locally, so these figures cannot establish a production improvement. Interaction duration from a lab trace is not field INP. The isolated production bundle was approximately 134 kB gzip for entry JavaScript, 47 kB gzip for CSS and 17 kB for the lazy HELIX capture. Charts auth, market sources and the archive have separate chunks. Field targets are LCP ≤2.5 s, INP ≤200 ms and CLS ≤0.1 at p75. [Core Web Vitals methodology](https://web.dev/articles/defining-core-web-vitals-thresholds)
