# VETO REAL TRADING — editorial outline

Status: planning. Target: 500–700-page book and 80–100 hours of coursework (not yet finished).

| Part | Topic | Status |
| --- | --- | --- |
| 01 | The Great Illusion: $100, promises, luck, marketing | six chapter drafts in RU/EN/HY |
| 02 | Money, credit, inflation and financial systems | Chapters 07–12: research drafts RU/EN/HY; further chapters pending |
| 03 | Bitcoin, Ethereum, stablecoins, tokenomics and custody | Chapters 13–15: research drafts RU/EN/HY; later subjects planned |
| 04 | Market microstructure and execution | Outline |
| 05 | Technical analysis and falsifiable tests | Outline |
| 06 | Derivatives, funding, leverage and liquidation | Outline |
| 07 | Expectancy, drawdowns, sizing and tail risk | Outline |
| 08 | Psychology and behavioral finance | Outline |
| 09 | Backtesting, selection bias, market regime shifts | Outline |
| 10 | Quantitative models, AI and uncertainty | Outline |
| 11 | Macroeconomics and cross-asset effects | Outline |
| 12 | Personal finance, debt, passive investing | Outline |
| 13 | Historical financial failures and their causes | Outline |
| 14 | Building and testing research-led strategies | Outline |
| 15 | When not to trade | Outline |
| 16 | Professional ethics and limits of knowledge | Outline |

Course levels: Foundation, Professional, Quantitative. Labs planned: Risk Simulator, Historical Scenario Lab, Strategy Research Lab. Never portray planned tools as already released.


## Volume I — The Great Illusion: drafts available

| № | Chapter | Languages | Status |
| --- | --- | --- | --- |
| 01 | Рынок тебе ничего не должен | RU/EN/HY | Editorial draft; first introduction |
| 02 | Индустрия, продающая уверенность | RU/EN/HY | Editorial draft |
| 03 | Когда прибыль — это случайность | RU/EN/HY | Editorial draft |
| 04 | Плечо не делает маленький счёт большим капиталом | RU/EN/HY | Editorial draft |
| 05 | Почему толпа приходит слишком поздно | RU/EN/HY | Editorial draft |
| 06 | Право ничего не делать | RU/EN/HY | Editorial draft |

The Russian manuscript is canonical; the English and Armenian chapters are editorial adaptations and can differ in length until language and technical review is complete. Do not label translations final. All chapters are preliminary components of the larger proposed 500–700-page book.

## Working interactive educational components

- **Risk Arithmetic Lab**: deterministic capital/target/leverage/fees/expectancy demonstration, no real exchange data and **not** a liquidation engine.
- **Foundation Reality Check 001**: six interactive comprehension questions, not a qualification, not an investment-performance assessment.

To complete each chapter: expand research depth, verify primary sources, supply reproducible calculations and cases, conduct independent fact-check and professional Armenian language review.


## Part II — Money and the Financial System (research drafts)

| № | Manuscript | Basis | Release state |
| --- | --- | --- | --- |
| 07 | What is money? Banknotes, deposits, reserves, stablecoin claims | BoE money primer, Federal Reserve money aggregates, IMF | Editorial draft; translations need native review |
| 08 | How bank lending creates deposits; why interbank settlements matter | BoE money creation, Federal Reserve, NY Fed | Editorial draft; simplified accounting examples |
| 09 | Inflation, real rates, market expectations and macro-to-crypto narratives | IMF, Federal Reserve, NY Fed | Editorial draft; no BTC price forecasts |

Part II is **not complete**. Future chapters should address central-bank and treasury balance sheets, sovereign debt and bond duration, international dollar funding, payment rails, debt cycles, fiscal-monetary interactions, and macro scenario analysis with appropriate evidence. Do not present these drafts as fully sourced technical monographs.

## Additional educational tool

**Money Lab 002** (three languages): self-contained, independently tested balance-sheet change scenarios for bank loan origination, interbank customer payment with sufficient reserves assumed, and same-bank principal repayment. Uses arithmetic only, no live market data, no banking credentials, and no portfolio advice.

**Editorial parity warning:** RU is the canonical longer research draft. EN/HY adaptations are educational summaries until full length and professional financial-language editing are complete. Check exact meaning, source mapping, legal context and arithmetic prior to final publication.


## Part II update: sovereign debt, bonds, dollar funding (editorial drafts)

| № | Chapter | Available manuscript | Status |
| --- | --- | --- | --- |
| 10 | Sovereign Debt: Whose Obligation Do You Own? | RU / EN / HY | Editorial draft. Different language lengths. |
| 11 | Bonds: Price, Yield and Duration | RU / EN / HY | Editorial draft, calculations require review. |
| 12 | Global Dollar Funding and Crypto Markets | RU / EN / HY | Editorial draft. BIS data dated end-March 2026. |

Part II now has **6 drafted chapters (07–12)**, not the whole planned 16-part book. **Publication gate**: independent technical fact-check of sources and all sample calculations, native Armenian edit, English translation-parity edit.

**Bond Lab 003**: works in the site without exchange integration. Semiannual fixed-coupon plain bond under a flat yield; outputs full model price, shocked price, Macaulay/modified duration and convexity approximation. It is an educational calculator, NOT professional auction pricing or a tradable quote.

## Adaptive layout verification protocol

Target CSS and manual QA at widths **280px (narrow Fold outer display), 320px, 360px, 375px, 390px, 430px, 768px, 1024px, 1366px, 1920px**. Include iPhone landscape and Fold inner display. Check at 200% zoom and with Armenian/Russian text:

1. Academy hero heading and cover stay inside viewport; no horizontal page scrolling.
2. Hero primary and secondary CTAs remain full-width touch targets on narrow mobile.
3. Reader chapter contents collapses on mobile and remains scrollable/sticky on desktop; opening chapter does not obscure the text.
4. Reader language switchers work and chapter hashes 01–12 restore; source links are keyboard reachable.
5. Risk Lab, Money Lab, Bond Lab and exam inputs stack at small widths and remain readable with touch targets.
6. Source cards wrap long titles; large figures cannot push a card past the viewport.
7. No changes to VETO trading, signals, portfolio, billing, APIs, authentication or connected wallets.

Automated checks enforce book files and model math; **CSS and static checks do not replace actual visual browser review at every size**.


## Part III — Cryptocurrency Anatomy (drafts released)

| Chapter | Subject | Manuscripts | State |
| --- | --- | --- | --- |
| 13 | Bitcoin UTXO, signatures, confirmations, on-chain data limits | RU / EN / HY | Draft |
| 14 | Ethereum accounts, gas, PoS, ERC-20 permissions, L2 risks | RU / EN / HY | Draft |
| 15 | Stablecoin redemption, reserves, self-custody, market cap and FDV | RU / EN / HY | Draft |

**Crypto Lab 004** has three self-contained educational calculators: Bitcoin input/change/fee conservation; Ethereum execution gas with base burn and priority fee; hypothetical token market capitalisation and FDV. No wallet connection, private keys, blockchain transaction broadcast, exchange account or orders.

**Editorial standards:** current issuer terms and third-party legal obligations are time-bound and jurisdiction-dependent; do not imply direct redemption rights for every token holder. All on-chain metrics need source attribution, timestamp and inference limits. No live trading signals or guarantees. RU manuscript is longer than EN/HY adaptations and the published site is explicitly an early editorial preview.

**Responsive QA extension:** verify iPhone, Android, Fold exterior/interior, landscape, tablet, laptop and desktop widths across Bitcoin/Gas/Token tabs; labels, large figures, input keyboard and selected state should not overflow or obscure the controls. Automated math/typecheck and successful Vercel build alone do not constitute cross-device visual proof.
