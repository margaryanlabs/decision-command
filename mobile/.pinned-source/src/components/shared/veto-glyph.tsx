import type { SVGProps } from "react";

export type VetoGlyphName =
  | "veto"
  | "enter"
  | "wait"
  | "reduce"
  | "exit"
  | "unavailable"
  | "structure"
  | "regime"
  | "liquidity"
  | "flow"
  | "derivatives"
  | "options"
  | "macro"
  | "onchain"
  | "portfolio"
  | "execution"
  | "event"
  | "world"
  | "evidence"
  | "memory"
  | "counterfactual"
  | "quality"
  | "lineage";
const paths: Record<VetoGlyphName, React.ReactNode> = {
  veto: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m6.5 17.5 11-11" />
    </>
  ),
  enter: (
    <>
      <path d="M3 12h16m-6-6 6 6-6 6M21 4v16" />
    </>
  ),
  wait: (
    <>
      <circle cx="12" cy="12" r="8" strokeDasharray="2 4" />
      <path d="M10 8v8m4-8v8" />
    </>
  ),
  reduce: (
    <>
      <path d="M4 5 19 20m-8 0h8v-8M4 13h4M4 17h4" />
    </>
  ),
  exit: (
    <>
      <path d="M21 12H5m6-6-6 6 6 6M3 4v16" />
    </>
  ),
  unavailable: (
    <>
      <circle cx="12" cy="12" r="8" strokeDasharray="2 4" />
      <path d="M8 12h8" />
    </>
  ),
  structure: <path d="M4 18V6m4 11V9m4 7V4m4 10V7m4 10V3M2 20h20" />,
  regime: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4v4m0 8v4M4 12h4m8 0h4" />
      <circle cx="14" cy="10" r="2" />
    </>
  ),
  liquidity: (
    <>
      <path d="M4 7h16M6 12h12M8 17h8" />
      <path d="m3 4 2-2 2 2m10 16 2 2 2-2" />
    </>
  ),
  flow: (
    <>
      <path d="M3 7h16l-3-3m3 3-3 3M21 17H5l3-3m-3 3 3 3" />
    </>
  ),
  derivatives: (
    <>
      <path d="M5 4v16M19 4v16M3 8h4m10 8h4M9 7l6 10M9 17l6-10" />
    </>
  ),
  options: (
    <>
      <path d="M3 18h7l8-12M3 21h18M5 3v18" />
    </>
  ),
  macro: (
    <>
      <circle cx="12" cy="12" r="8" />
      <ellipse cx="12" cy="12" rx="4" ry="8" />
      <path d="M4 12h16" />
    </>
  ),
  onchain: (
    <>
      <rect x="3" y="8" width="6" height="8" rx="2" />
      <rect x="15" y="8" width="6" height="8" rx="2" />
      <path d="M7 12h10" />
    </>
  ),
  portfolio: (
    <>
      <rect x="4" y="7" width="16" height="13" rx="2" />
      <path d="M9 7V4h6v3M4 12h16m-8-2v4" />
    </>
  ),
  execution: (
    <>
      <path d="M3 5h6l6 14h6M3 19h6l6-14h6m-3-3 3 3-3 3m0 8 3 3-3 3" />
    </>
  ),
  event: (
    <>
      <path d="M7 3v4m10-4v4M4 10h16" />
      <rect x="4" y="5" width="16" height="16" rx="2" />
      <circle cx="12" cy="15" r="2" />
    </>
  ),
  world: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m5 8 5-2 3 4-2 3 4 2-1 5M17 6l-2 3 5 2" />
    </>
  ),
  evidence: (
    <>
      <path d="M7 3h8l4 4v14H5V3h2m8 0v5h4M8 12h8m-8 4h5" />
    </>
  ),
  memory: (
    <>
      <path d="M5 8 12 4l7 4-7 4-7-4Zm0 5 7 4 7-4m-14 5 7 4 7-4" />
    </>
  ),
  counterfactual: (
    <>
      <path d="M4 20V4m0 9h7l8-8M4 13h7l8 6" />
      <path d="M15 5h4v4m-4 10h4v-4" strokeDasharray="2 2" />
    </>
  ),
  quality: (
    <>
      <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  lineage: (
    <>
      <circle cx="5" cy="5" r="2" />
      <circle cx="19" cy="12" r="2" />
      <circle cx="5" cy="19" r="2" />
      <path d="M5 7v10m2-12h3v7h7M7 19h3v-7" />
    </>
  ),
};

export function VetoGlyph({ name, ...props }: SVGProps<SVGSVGElement> & { name: VetoGlyphName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
