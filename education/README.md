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

## Reader release: local chapter milestones (October 2026)

- Reader displays which chapters readers **explicitly mark as read**. This is a reading milestone, **not** a quiz pass, educational certificate, or evidence of financial competence.
- The chapter-progress bars, last-opened chapter and completed chapters are stored in the current browser only; nothing is sent to VETO, an exchange, Supabase, a trading account, or an analytics service.
- Completion is distinct for RU, EN and HY because these are differently edited manuscript versions. Previously stored V3 per-chapter progress and last-opened chapter remain readable.
- If the browser clears storage, is blocked from using it, or the reader switches devices, the milestones are not transferable. Readers can mark a chapter unfinished. Full account sync/export is **not** promised.
- Reader recognizes numbered and bullet-list exercise blocks as semantic lists. This does not turn manuscript Markdown into a fully-featured publishing engine; tables, bibliography and full typographic QA remain on the editorial roadmap.
- Chapter 01 gained an expanded treatment of evidence vs gains, turnover costs, a three-page validation protocol and the right not to trade in all three editions. The English and Armenian text still require a human editorial/financial-terminology review before being marked final.

## Foundation learning path (formative beta, October 2026)

`/academy/foundation` is a real reader-to-lab study journey inside the EXISTING VETO app. It links all nine existing Foundation lesson outlines (001–009), all 30 draft book chapters and the corresponding nine working educational labs. The short on-page teaching briefs, research tasks and single-question formative self-checks are localized RU/EN/HY; longer Foundation instructor manuscripts in `education/course/foundation` remain primarily English editorial drafts. This is not a completed 80–100-hour curriculum and is not a professional trading credential.

The navigation shows 9 units and saved **formative check milestones**. A correct answer grants one local study marker, not qualification or educational exam certification. Answers are replayable; wrong options receive explanatory feedback, and a user can study later units in any order. No account, trading, wallet, Supabase, telemetry, grades server, or monetization is used. Browser storage is per language and device; if storage is unavailable, markers are session-only.

Editorial acceptance still requires an expert verification of figures, translations (especially HY), links and sample assumptions. The existing /academy/book reader, protected VETO workspaces, trade bot and market service are unchanged. Test with `npm run test:academy`, typecheck, production build and real browser QA including keyboard navigation/280px outer Fold/200% zoom.

The build pipeline now generates TanStack route types BEFORE the TypeScript prebuild check, using the same installed router generator as the Vite plugin; no generated `routeTree.gen.ts` manual patch.
