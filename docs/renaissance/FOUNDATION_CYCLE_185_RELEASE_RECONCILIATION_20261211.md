# Renaissance Cycle 185 — owner release reconciliation (2026-12-11)

Owner rejected standalone legacy Charts Review URL. It is not the current product. Preserve QA-only foundation PR #1079; do not rebase or reset it. Actual Render live and Mobile preview deploy SHA `a55aedcd1a0ba34819e1610ac0ca2a1315ada710` (Dec 6; dep-dcaaieuk1f9s739b4hf0 and dep-dcaaigek1f9s739b4o3g). Genesis QA live `7b5918e2a0b9f9ef20cdfaf9d5d814fb583d8bad` (Dec 5; dep-dc9u1cl9el5s73fjvblg). Mobile PR #983 HEAD `049de130704b395023df4df2d88b74418593a82f`. Foundation HEAD `dcf27eafdfdb1401baf0684f7f2710e0e836d9c3` (464 commits / 533 changed files; static review PASS is not product acceptance).

## First release-base overlay
All 26 paths from Genesis PR #1059 were inspected at original base `15043c3beb3490b5caab76ca5383f3e38e3afa3e`, actual live SHA, and Genesis HEAD. For each path, the live blob equals the original PR base blob or both were absent. Thus exact Genesis blobs can be overlaid on the actual live commit without overwriting changes on those paths. Preserve all other live tree entries. No wholesale merge of divergent branches. Exact source blobs:

- `docs/veto-landing/COMPLETION.md` — `68a0efd18dd8ca9768e032e637379f03c1dcd31e`
- `docs/veto-landing/GENESIS.md` — `8aad6f1768c3350cc548780dc7997439c1e77bad`
- `public/assets/genesis/ai-workspace-en.webp` — `15687c635802948351d2dcec4ea07929e41a0e4a`
- `public/assets/genesis/ai-workspace-ru.webp` — `f32a58dd838d9d18593d7ec6ce9d4cd00c843d81`
- `public/assets/genesis/instrument.webp` — `4c2a98a4fc599902db7f7715b76543e5a270e96f`
- `public/assets/genesis/manrope-OFL.txt` — `e271172a9ed0cddc895aabb6509f1c7d880b492d`
- `public/assets/genesis/manrope-cyrillic.woff2` — `18973fb4535f2fd939b7c356f972346ce68be90a`
- `public/assets/genesis/manrope-latin.woff2` — `f3122c17df2a36e4971193cc53c1ed8dba44f22f`
- `public/assets/genesis/social.png` — `ad2df39e07f52b2a9cccdb01c21fbaada4541204`
- `src/components/charts/genesis/veto-genesis-evidence.tsx` — `0b98421254523f36168f650a073a2a390fd45324`
- `src/components/charts/genesis/veto-genesis-hero.tsx` — `d0722d66984ec3c60ef7252b0e67f3d89f81dac0`
- `src/components/charts/genesis/veto-genesis-research.tsx` — `7250da7dcecd922fd8bbc1575fac3399c189382b`
- `src/components/charts/genesis/veto-genesis-scenes.tsx` — `bf1cd5dadd4db134ab4e112e3134f5302ae8a082`
- `src/components/charts/genesis/veto-genesis.css` — `77e9f3ca3252c17b65a77b5e29f529de5a6f5202`
- `src/components/charts/veto-charts-global-nav.tsx` — `2fec70f979028ac69739ec7240b213955a974bd0`
- `src/components/charts/veto-charts-v86-landing.tsx` — `975e46b9aafb66a69ed51f2d37ee42611b0916ee`
- `src/components/charts/veto-charts-v87-motion-chart.tsx` — `2692f9824245189f845cb4018d58decfb2f8bd2e`
- `src/components/charts/veto-helix-kinetic-story.tsx` — `653459a28c2cee476a3667ae987dd97ca3fa852d`
- `src/lib/veto-charts-crawler.server.ts` — `f2b583190a8f840dbc9bc3b68f03bb300af2aaec`
- `src/lib/veto-charts-public-seo.ts` — `f3552a2437068ef57c218959be479f0792218607`
- `src/routes/__root.tsx` — `c32412ba7ed9839cd3d4961ecf4fc029f165ed29`
- `src/routes/index.tsx` — `e0076475d56a7d3b745639d510c3688cfaa95e84`
- `tests/veto-charts-v86-entry.test.mjs` — `35e1911dcc9635c597f2382739b322089732115b`
- `tests/veto-charts-v87-motion-landing.test.mjs` — `ec1878014cf6a20541c4a0113289f21a7b34b011`
- `tests/veto-helix-premium-interaction.test.mjs` — `174920aa12b7e743b5a3ab42957e8e3cd6874610`
- `vite.config.ts` — `0d556a9844292a3de2d07e1d343766cfb68239c8`

This is a source-level reconciliation candidate only. It does not import all Foundation or Mobile changes. Full SSR typecheck, route generation, Genesis/Charts browser QA, responsive/owner acceptance, Native/Hybrid regression, PostgreSQL and HELIX remain required. Production HOLD; no deployment or paid services requested. Do not present static review URL as latest product.
