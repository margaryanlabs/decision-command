const commercialResearchPaths = new Set([
  "/markets",
  "/world-macro",
  "/treasury-rates",
  "/scalp",
  "/invest",
  "/ipo",
  "/portfolio-ledger",
  "/portfolio-performance",
  "/portfolio-scenarios",
]);

const aliases = new Map([
  ["/charts", "/veto-charts"],
  ["/eye", "/eye-lite"],
  ["/world-macro", "/markets"],
  ["/treasury-rates", "/markets"],
  ["/ipo", "/invest"],
  ["/portfolio-ledger", "/portfolio"],
  ["/portfolio-performance", "/portfolio"],
  ["/portfolio-scenarios", "/portfolio"],
  ["/faq", "/support"],
]);

function cleanPath(pathname: string) {
  return pathname.replace(/\/+$/, "") || "/";
}

export function isPublicResearchWorkspace(pathname: string) {
  const path = cleanPath(pathname);
  return commercialResearchPaths.has(path) || /^\/asset\/[^/]+$/.test(path);
}

export function chartsWorkspaceDestination(pathname: string) {
  const path = cleanPath(pathname);
  if (path.startsWith("/asset/")) return "/markets";
  if (path === "/billing" || path.startsWith("/billing/")) return "/pricing";
  return aliases.get(path) ?? path;
}

/** Commercial navigation destinations, not capability or entitlement grants.
 * Today reuses the existing account overview; ATLAS currently reuses Eye.
 * Neither alias claims completion of the future dedicated product. */
export const RENAISSANCE_WORKSPACES = {
  today: "/account",
  terminal: "/veto-charts",
  ai: "/veto-ai",
  atlas: "/eye-lite",
  helix: "/helix-private",
} as const;
