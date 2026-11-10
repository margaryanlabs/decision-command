# VETO Intelligence / VETO Charts — Organic Launch Kit
**Date:** 2026-11-10
**Canonical public brand:** VETO Intelligence
**Primary domain:** https://vetointelligence.com (confirm DNS/host ownership and production attachment before launch)
**Secondary domain:** vetointelligence.org (do not index a duplicate; redirect to .com after verifying ownership)
**Source:** margaryanlabs/decision-command
**Release baseline:** release/veto-charts-v109-paper-rc-20261109
**Status:** implementation proposal, not a claim that production SEO or Google indexing is live.

## Positioning

**Category:** Explainable trading decision intelligence.

**One-liner:** VETO Intelligence turns market charts, evidence and risk controls into clearer, reviewable trading decisions.

**Hero title:** Understand the market. Question the signal. Know the risk.

**Hero description:** VETO Charts combines interactive market visualization with explainable structure, context and research. Explore what the market is showing, see the evidence behind chart annotations, and test a trading idea before risking capital.

**Tagline:** Intelligence before execution.

**Differentiation (without unverifiable superlatives):** A transparent path from observation → interpretation → risk review → paper validation → decision history. Not a profitable-signal guarantee, not yet a live-execution promise.

**Brand spelling:** VETO Intelligence (parent); VETO Charts (public product). Avoid confusing "VETO" with veterinary products. Use "trading / markets / crypto" in each first mention.

## Production SEO gate

The current isolated preview has three intentional anti-index mechanisms:
- review/charts/index.html has a robots noindex tag
- vercel.json issues an X-Robots-Tag noindex on all routes
- render.yaml (review service) issues an X-Robots-Tag noindex

**Never simply remove these restrictions from review/staging globally.**

The opt-in production build creates distinct indexable metadata for the public home and chart routes only. Every other route retains the review's noindex tag.

To build the candidate:

    npm ci --no-audit --no-fund
    npm run test:charts-public-seo
    VETO_PUBLIC_INDEXING=1 VETO_CANONICAL_ORIGIN=https://vetointelligence.com npm run build:charts-public

Output: dist/charts-review with unique page titles, meta descriptions, canonicals, Open Graph, Twitter tags, JSON-LD, robots.txt and sitemap.xml.

**Before attaching the .com domain to production:**
1. Confirm the right production Render workspace/service (do not switch a preview or change infrastructure without identifying the workspace).
2. Ensure the production service uses the tested build and serves / and /veto-charts/ successfully.
3. Ensure its response DOES NOT contain X-Robots-Tag: noindex or other response-level index blocks. Review service should retain its noindex.
4. Test canonical 200 status and actual HTML with an anonymous visitor, including mobile. Check that /login, /register and /account retain noindex.
5. Ensure SSL, https redirect, www/non-www resolution, and only one canonical host. After verification, redirect .org to .com with a permanent 301/308; do not use both as indexable mirrors.
6. Verify the https://vetointelligence.com domain property in the **free Google Search Console** and Bing Webmaster Tools. Submit https://vetointelligence.com/sitemap.xml. Check URL Inspection for / and /veto-charts/.
7. Beware that this is a client-rendered Vite app. Canonicals/meta/JSON-LD help, but static prerender or SSR for marketing pages is recommended before large-scale content expansion. JS-only text is a discovery limitation, not a ranking tactic.

## Priority search intent, not invented keyword volumes

### Tier 1: branded, lower competition
- VETO Intelligence
- VETO Charts
- VETO trading terminal
- vetointelligence charts

### Tier 2: feature intent
- explainable crypto charts
- AI chart analysis with evidence
- crypto market structure visualization
- chart support and resistance explained
- paper trading risk review

### Tier 3: educational, broader competition
- how to read market structure
- why support and resistance levels fail
- paper trading vs live trading
- how to backtest without look-ahead bias
- trading decision journal template

Build one genuinely useful, indexable URL per distinct intent. Avoid stuffing keywords or manufacturing thousands of near-identical pages.

## Minimum editorial landing pages to build *after* readiness checks

- /how-it-works — product workflow and real screenshots; verified feature list and what is not released
- /explainable-charts — actual structure rationale, data source/freshness and limitations
- /paper-trading — controlled simulated execution, slippage model, no guarantee of live profitability
- /methodology — observed vs inferred vs simulated; evaluation and bias controls
- /compare/tradingview — fair comparison with product limitations, not a claim of superiority
- /research/market-structure — an original, sourced educational lesson, not invented rankings
- /changelog — dated and accurate releases
- /about — real founder/team identity and contact

Do **not** add URL placeholders to the sitemap until these routes have actual unique content and pass production 200 checks.

## External distribution: real editorial outreach only

**Week 1:** Verify .com, indexability, Search Console and Bing; publish honest launch explanation and screenshots. Correct LinkedIn/Instagram/Threads/GitHub bio links to the canonical host.

**Weeks 2–3:** Publish 2 technical explainers/week with actual VETO chart screenshots and reproducible examples. Share insights first on LinkedIn, X and trading-related Reddit communities when their rules permit. Link only when relevant, no mass spam.

**Week 4:** Create a free, genuinely valuable chart-analysis entry experience and one educational landing page. Launch on appropriate communities/directories such as Product Hunt and AlternativeTo only when accepted and accurately categorized; avoid fake endorsements.

**Weeks 5–8:** Publish transparent comparison, non-promotional methodology article, demo video, founder walkthrough. Seek independent product reviews from relevant trading educators or researchers, without buying links or requiring positive reviews.

**Media thesis (reusable weekly cadence):** 70% market education / original analysis, 20% VETO use cases, 10% product updates. Distinguish real live observations from historical examples and simulated research.

## Copy-ready announcement (EN)

VETO Intelligence is building a trading decision platform, starting with VETO Charts.

Charts show price. Traders still need to know why a level matters, what the evidence actually supports, and when the risk is not worth taking.

Our approach connects interactive market charts with explainable context, structured risk thinking and paper validation. We are building in public and will show what works, what remains experimental, and what comes next.

Explore: https://vetointelligence.com

No guaranteed returns. No magic signals. Better questions before capital acts.

## Короткий анонс (RU)

Мы строим VETO Intelligence — платформу для осмысленных торговых решений. Первый публичный продукт — VETO Charts.

Обычный график показывает цену. Мы хотим показывать ещё и логику: почему уровень важен, откуда взяты данные, какие есть риски и как проверить идею до реальной сделки.

Публикуем разработку открыто и отдельно отмечаем функции, которые пока находятся в тестировании.

https://vetointelligence.com

## Reporting / success criteria

Collect a **real baseline** before quoting ranks, backlinks or traffic. From Search Console: indexed pages, impressions, clicks, CTR, average position, queries. From GA4/privacy-preserving analytics: organic landing sessions, activation (open chart), registration completion, return visits, qualified leads. Review weekly.

First four weeks: 2 indexable core routes verified; no unexplained 5xx; one trustworthy analytics funnel; four original pieces of helpful content; at least five relevant, permission-based community conversations. These are execution milestones, **not traffic or revenue guarantees**.

Avoid bought backlinks, fabricated reviews, keyword stuffing, automated mass postings, scraped duplicate content or promises of certain trading profit.
