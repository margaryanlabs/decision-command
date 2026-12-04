# HELIX Private V246 — Approved dual-screen visual implementation
Date: 2026-11-23
Status: source implementation in Draft PR, NOT production
Source of design: two user-approved generated reference images in the conversation:
1. VETO Research / Explore — premium wire mesh, 674,802,060 historical research snapshot, interactive five-stage process, research evidence and market CTA
2. HELIX Paper Command Center — premium paper status, actual empty-ledger UX, layered geometry and clear workspace links

## Fixed scope and visual acceptance
Use Obsidian Black `#0A0A0C`, VETO Burgundy `#681A2B`, VETO White `#F5F5F6` and neutral graphite/grays. Avoid pink/magenta/purple/orange/yellow for premium controls. Implement the geometry as real responsive deterministic SVG with accessible labels, not a stretched, low-resolution screenshot, and no synthetic market performance charts.

### Research page: only `/helix-private?view=explore&mode=live`
- Existing `HelixResearchScale` and `HelixResearchEvidence` stay source-bound; the historical count remains a 10 Oct 2026 *reported historical snapshot* and does not become a real-time balance, fills, proof of profitability or current number of database rows.
- Original separate evidence dossiers and funding/candle counts remain intact.
- Five interactive steps: Observe → Research → Challenge → Decide → Control. Focused descriptions change with keyboard-accessible selection and are grounded as decision methodology, not live bot signals.
- Original original SVG mesh/orbital research illustration, technical mini candles explicitly decorative, layered geometry CTA.
- Membership/pricing information remains non-gating. `$149/month` displays the known plan price; customer checkout cannot bypass server approval.
- Market CTA links to the existing Markets workspace.

### Paper: no archive duplication
- The prior `{view === "intelligence" && <HelixResearchScale .../>...}` branch is removed, so the large historic count never renders beneath Paper Command Center. Only Discover mounts the research components.
- Original `VetoHelixCommandCenter` owner-scoped Charts RLS, genuine run/tick state, statusline, event timeline, risk intervention and funding remain unchanged.
- Distinct UI for **server-confirmed EMPTY** only: 'Inactive / 0 journal entries / 0 Paper decisions', layered empty illustration, mandatory Paper-safe CTA, three actionable next-step cards and continuation CTA.
- Other phases (`LOADING`, `SIGNED_OUT`, `LEDGER_NOT_READY`) cannot display '0' as if verified, and loaded runs retain all existing genuine data panels.
- Corrected prior Paper risk CTA from `?view=risk` (which defaulted to Live) to `?view=risk&mode=paper`.
- Paper selected mode appears first visually with CSS order while Live remains primary/default for unqualified visits and existing trading controls remain untouched.

### Palette cleanup
A route-scoped `veto-helix-v246-approved.css` overrides inherited rose/pink Risk Mandate styles (presets, selected buttons, range sliders, badges, save buttons and focus). No CSS changes outside HELIX. The visual design uses brand Burgundy / charcoal / neutral white instead of pinkish active fills.

### Responsiveness, safety and sources
- Desktop 1440+, tablet 820, Fold open ~733, mobile 430/390/375/360/344/320 with dynamic grid and exact-width number handling.
- Keyboard focus, reduced-motion, CSS scoped in `[data-veto-helix-workspace][data-helix-visual-v246]`, no global base style or account/billing/execution API modifications.
- SVG mesh and mini-candle motifs are visually decorative only. They are not real market candles, PnL, returns, trades or valid trading signals.
- RU/EN bilingual copy preserved.

## Files
- `src/components/charts/veto-helix-visual-art-v246.tsx` original SVG mesh, orbital sphere, layered stack and decorative market-style motif.
- `src/components/charts/veto-helix-v246-approved.css` new route-scoped visual system.
- `src/routes/helix-private.tsx` Discover sole research location, Paper mode label/routing and approved research content order.
- `src/components/charts/veto-helix-research-evidence.tsx` deterministic visuals and five interactive stages.
- `src/components/charts/veto-helix-command-center.tsx` Paper-only geometry, confirmed empty state, genuine mode-correct links.
- `tests/veto-helix-approved-visual-v246.test.mjs` independent regression contract in `npm run test:helix`.
- Existing V23/V31 tests updated from the obsolete duplicate-research requirement to sole-Discover acceptance.
- Browser QA now checks Discover, Paper and Risk at narrow/full widths with real Chromium, all GET/HEAD only.

## Release gates (before any production)
- [ ] `npm run test:helix` actual Node execution
- [ ] TypeScript Charts and full app
- [ ] Production Vite/Nitro bundle
- [ ] Chromium audit on all 13 widths, plus explicit Discover/Paper/Risk checks
- [ ] Verify on actual Samsung Fold 5, RU/EN and keyboard
- [ ] Confirm historical metric provenance, genuine Paper ledger, no visual duplication and no unintended checkout/trade mutation
- [ ] Compare current branch HEAD/parallel PRs, protect Release branch and Render LABS production
- [ ] Owner release acceptance after green isolated QA

**No production changes, Supabase writes, billing changes or live order execution are part of this visual PR.**
