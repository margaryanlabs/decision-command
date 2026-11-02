/**
 * VETO workspace taxonomy.
 *
 * Navigation group membership and shell context are shared by the desktop
 * sidebar, mobile drawer, command palette and route banner. URLs remain
 * unchanged; authorization stays in the router/server access layer.
 *
 * Do not advertise an unmerged route here (for example, /charts while #690
 * is still draft).
 */
export type VetoWorkspaceMode =
  | "public"
  | "operations"
  | "decision"
  | "market"
  | "capital"
  | "research"
  | "learn"
  | "account"
  | "system";

export const TOOL_GROUPS = [
  {
    id: "trade",
    en: "Trade controls",
    ru: "Контроль сделок",
    mode: "capital",
    paths: ["/risk", "/terminal", "/flow", "/alerts", "/bots", "/paper-trading"],
  },
  {
    id: "intelligence",
    en: "Intelligence & AI",
    ru: "Разведка и ИИ",
    mode: "research",
    paths: ["/explore", "/fio", "/network", "/discover", "/ai"],
  },
  {
    id: "research",
    en: "Research & validation",
    ru: "Исследования и проверка",
    mode: "research",
    paths: ["/research-ops", "/alpha-factory", "/research-discovery", "/research-prospective", "/models", "/edge-lab"],
  },
  {
    id: "outcomes",
    en: "Outcomes & learning",
    ru: "Результаты и обучение",
    mode: "learn",
    paths: ["/journal", "/casebook", "/analytics", "/behavior-memory", "/behavior", "/playbooks"],
  },
  {
    id: "system",
    en: "System & account",
    ru: "Система и аккаунт",
    mode: "account",
    paths: ["/connections", "/runtime", "/account", "/profile", "/growth", "/automations"],
  },
] as const satisfies ReadonlyArray<{
  id: string;
  en: string;
  ru: string;
  mode: VetoWorkspaceMode;
  paths: readonly string[];
}>;

/**
 * Unified Noir only defines presentation context, not access authorization.
 * Public Academy/Eye stay public; protected /app, portfolio, bots and risk
 * remain gated by the existing route shell.
 */
export type VetoSpace = "now" | "markets" | "eye" | "research" | "academy" | "my-veto";

export function resolveVetoSpace(pathname: string): VetoSpace {
  if (matchesWorkspacePath(pathname, "/academy")) return "academy";
  if (matchesWorkspacePath(pathname, "/eye") || matchesWorkspacePath(pathname, "/gods-eye")) return "eye";
  if (matchesWorkspacePath(pathname, "/markets") || matchesWorkspacePath(pathname, "/asset") ||
      matchesWorkspacePath(pathname, "/terminal")) return "markets";
  if (matchesWorkspacePath(pathname, "/portfolio") || matchesWorkspacePath(pathname, "/profile") ||
      matchesWorkspacePath(pathname, "/account") || matchesWorkspacePath(pathname, "/bots") ||
      matchesWorkspacePath(pathname, "/paper-trading") || matchesWorkspacePath(pathname, "/risk") ||
      matchesWorkspacePath(pathname, "/settings")) return "my-veto";
  if (matchesWorkspacePath(pathname, "/research-terminal") ||
      matchesWorkspacePath(pathname, "/alpha-factory") ||
      matchesWorkspacePath(pathname, "/frontier") ||
      matchesWorkspacePath(pathname, "/research-ops") ||
      matchesWorkspacePath(pathname, "/history-lab") ||
      matchesWorkspacePath(pathname, "/models") ||
      matchesWorkspacePath(pathname, "/research-discovery") ||
      matchesWorkspacePath(pathname, "/research-prospective")) return "research";
  return "now";
}

/**
 * Resolve the main visual destination of a deep link for navigation only.
 * Unknown system/operator pages return null so the More drawer stays active.
 * This does not authorize access or redirect users.
 */
export function primaryVetoDestination(pathname: string):
  "/app" | "/markets" | "/eye" | "/research-terminal" | "/academy" | "/portfolio" | null {
  if (matchesWorkspacePath(pathname, "/app")) return "/app";
  if (matchesWorkspacePath(pathname, "/academy")) return "/academy";
  if (matchesWorkspacePath(pathname, "/eye") || matchesWorkspacePath(pathname, "/gods-eye")) return "/eye";
  if (["/markets", "/asset", "/terminal"].some((route) => matchesWorkspacePath(pathname, route))) return "/markets";
  if (["/research-terminal", "/research-ops", "/alpha-factory", "/research-discovery",
       "/research-prospective", "/frontier", "/history-lab", "/models", "/edge-lab"]
       .some((route) => matchesWorkspacePath(pathname, route))) return "/research-terminal";
  if (["/portfolio", "/profile", "/account", "/bots", "/paper-trading", "/risk", "/settings"]
       .some((route) => matchesWorkspacePath(pathname, route))) return "/portfolio";
  return null;
}

/** Exact path or descendant; avoids matching /risk when URL is /risk-check. */
export function matchesWorkspacePath(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(route + "/");
}

/** Resolve context only, never access rights or the health of a data source. */
export function resolveWorkspaceMode(pathname: string, authenticated: boolean): VetoWorkspaceMode {
  if (!authenticated) return "public";
  if (
    pathname.startsWith("/operator-") ||
    pathname.startsWith("/pilot") ||
    pathname.startsWith("/enterprise-")
  ) return "operations";

  if (matchesWorkspacePath(pathname, "/runtime") || matchesWorkspacePath(pathname, "/system-status")) {
    return "system";
  }
  if (matchesWorkspacePath(pathname, "/markets") || matchesWorkspacePath(pathname, "/asset")) {
    return "market";
  }
  if (
    ["/portfolio", "/bots", "/paper-trading"].some((route) => matchesWorkspacePath(pathname, route))
  ) return "capital";
  if (matchesWorkspacePath(pathname, "/settings")) return "account";

  for (const group of TOOL_GROUPS) {
    if (group.paths.some((route) => matchesWorkspacePath(pathname, route))) {
      return group.mode;
    }
  }

  if (
    ["/research-terminal", "/intelligence", "/gods-eye", "/frontier", "/history-lab", "/research-review", "/research-health", "/research-replication", "/research-terminal"].some(
      (route) => matchesWorkspacePath(pathname, route),
    ) ||
    pathname.startsWith("/frontier_")
  ) return "research";

  return "decision";
}
