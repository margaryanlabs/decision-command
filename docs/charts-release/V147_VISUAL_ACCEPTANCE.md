# VETO Charts v147 — visual acceptance / Визуальная приёмка

**Candidate branch only; visual concept is not a screenshot of deployed product.**

## What changed in real source / Что действительно поменялось в коде

The actual candidate includes `src/components/charts/veto-charts-obsidian-glass.css`, activated by `html[data-veto-charts-glass="true"]`. It is shipped by the isolated static Charts entry in `review/charts/main.tsx`, and by the SSR root only on Charts product deployments.

| Section | New skin | What must remain untouched |
|---|---|---|
| Terminal | graphite header, wine tab underline, consistent focus | candle canvas and trading semaphores |
| Decision Surface | understated burgundy edge highlight, muted heading, clearer evidence containers | WAIT, invalidation, risk and data-quality states |
| Paper Dock | matching panel chrome and paper label, small highlight edge | heartbeat, account ownership, executions and outcomes |
| Landing | obsidian cards, muted rose decorative icon accents, wine CTAs | live/schematic distinctions and every legal statement |
| Account | member cards, navigation and less coral on primary CTAs | auth, disabled and verified subscription states |
| Eye Lite | graphite context / source panels | globe texture, event data, provenance and outages |
| Community | glass discussion cards and bilingual navigation | moderation, replies and evidence verification |
| Membership / Founding | premium price cards, comparison, neutral disabled controls | actual payment off, provisional pricing clearly labelled |
| Academy | reading desk, lab/practice panels | selection, correctness, scores and accessibility |

## Acceptance on desktop

- Review screenshots at 1440×900 and 1280×800.
- Hierarchy: the chart remains the largest, clearest visual surface; research panels are secondary.
- No unexpectedly glowing neon/red/orange icons, and no glass behind actual candle data.
- Paper and Decision badges are legible without communicating profit/guarantees.
- Chart gestures, prices, source badges, keyboard navigation work.
- New styles are absent on separate institutional Intelligence deployment.

## Acceptance on mobile

- Check 430×930, 390×844 and 360×800, plus Galaxy Z Fold 5 inner/cover dimensions.
- No horizontal overflow, text overlaps or unresponsive panels.
- Backdrop blur disabled below 800px. Respect reduced-motion/transparency.
- Touch interactions remain responsive and header controls fit.
- Community, Pricing, Academy and Eye Lite deep-links all open.

## Not-yet-certified conditions

- GitHub CI reports startup_failure with zero jobs.
- Vercel has build-rate-limit errors.
- No real Vite build, Playwright snapshots of real product, two-account Supabase tests or Render deploy have run here.
- The independent, visually useful sandbox concept supplied to the founder is explicitly **illustrative**, not evidence the UI is deployed.
- Live Eye Lite contextual feed needs `/api/eye-lite-context`; static build alone must disclose unavailable data.
- No enabled merchant and no applied Community RLS migration are assumed.

**Production release permission depends on green build + real browser/device QA + service verification + rollback.**
