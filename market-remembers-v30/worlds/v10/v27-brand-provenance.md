# Market Remembers V27 — canonical VETO brand provenance

Source repository: \`margaryanlabs/decision-command\`, main snapshot
\`d030c1d9c267e30d428dbf05b2862545aac36dc0\`, inspected 2026-11-06.

Assets copied unchanged:
- \`public/veto-mark.svg\` → \`worlds/v10/v27-veto-mark.svg\`.
- \`public/assets/fonts/inter-latin-wght-normal.woff2\` → \`worlds/v10/fonts/inter-latin-wght-normal.woff2\`.
- \`public/assets/fonts/inter-cyrillic-wght-normal.woff2\` → \`worlds/v10/fonts/inter-cyrillic-wght-normal.woff2\`.

Source of the VETO black/white/red hierarchy:
\`src/veto-red-theme.css\` and \`src/styles.css\`.
Source of wordmark spacing and brand icon usage:
\`src/components/shared/logo.tsx\`.

Canonical tokens:
- Primary accent: #ff553d
- Background: #000000
- Surface: #030303
- Foreground: #ffffff
- Hairline: rgba(255,255,255,.085)
- Muted: rgba(255,255,255,.58)
- Typography: Inter variable (Latin and Cyrillic locally bundled)

**Scope:** Brand and presentation integration only.
Market Remembers is a separate product from VETO Intelligence/Decision Command.
We reuse authorized design assets, not the trading engine, trade recommendation
language, price data, or any claims of verified users.

**Visual QA warning:** static code tests do not certify Android/Fold WebGL
rendering. Test on touch devices before calling the UI production quality.
