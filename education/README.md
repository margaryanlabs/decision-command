# VETO ACADEMY — REAL TRADING

**Status:** editorial foundation / public preview. This is an extension of the existing VETO decision-command product; do not create a new application or bypass existing risk gates.

## Editorial and product contract

- Book name: **VETO — REAL TRADING**; RU «Финансы без розовых очков», EN “Finance Without Illusions”, HY «Ֆինանսներ՝ առանց պատրանքների».
- Motto: **The Market Owes You Nothing**.
- Book and course are distinct: reading develops understanding; lessons and simulations test comprehension.
- RU is the editorial source draft; EN and HY are adapted editions. Never label an untranslated or abbreviated chapter “complete”.
- Canonical manuscripts: `education/book/{ru,en,hy}/`. Site reader imports the corresponding Markdown as text — don't keep another editable copy inside React.
- Editorial rules: `education/editorial/manifesto.ru.md`.
- Roadmap and publication statuses: `education/editorial/outline.md`.
- Sources and limitations: `education/research/source-register.md`.

## Delivery rules

1. Every claim about real-world data gets an identified source, date, population, and limits.
2. Every example must distinguish **illustration**, **hypothesis**, **backtest**, and **observed outcome**.
3. Do not publish marketing that implies guaranteed profits or occupational qualification.
4. Explain risk of debt-financed trading, margin, liquidation, counterparty exposure, and financial distress.
5. Keep courses and labs behind clear draft/coming-soon labels until a working implementation exists.
6. Book versions get editorial review for terminology and financial accuracy. Armenian requires human language review before being declared final.
7. Site preview is free and does not require an exchange connection, deposit, or subscription.
8. Do not bundle trading execution, API secrets, custody or live financial advice into the academy.

## Publishing workflow

Research memo → Russian draft → maths and factual review → source verification → EN/HY adaptation → native-language review → preview → final release → PDF/EPUB. Any correction to a claim or formula creates a translation parity task.

## Initial routes

`/academy` — Academy front page, book/course/lab status; `/academy/book` — reader with RU/EN/HY selector and local reading progress.

The full book (target 500–700 pages) and course (target 80–100 hours) **are not finished**. A chapter preview and a working editorial pipeline are the first deliverable.
