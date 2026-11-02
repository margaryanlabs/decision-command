import {
  Activity,
  Bell,
  Beaker,
  BookOpen,
  BookOpenCheck,
  Bookmark,
  Bot,
  Brain,
  BrainCircuit,
  ChartNoAxesCombined,
  Compass,
  Eye,
  FlaskConical,
  GraduationCap,
  Gauge,
  History,
  LayoutDashboard,
  LineChart,
  Link2,
  Network,
  Plug,
  RadioTower,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Terminal,
  UserRound,
  Wallet,
  Workflow,
} from "lucide-react";

export interface NavItem {
  labelKey: string;
  fallback: string;
  to: string;
  icon: typeof Gauge;
}

/**
 * VETO 3.0 / Unified Noir. Six true destinations; specialist tools remain
 * reachable in the shared workspaces disclosure and command palette.
 * Public Eye and Academy do not acquire authentication restrictions.
 */
export const PRIMARY_NAV: NavItem[] = [
  { labelKey: "vetoNow", fallback: "VETO NOW", to: "/app", icon: LayoutDashboard },
  { labelKey: "markets", fallback: "Markets", to: "/markets", icon: LineChart },
  { labelKey: "godsEye", fallback: "VETO Eye", to: "/eye", icon: Eye },
  { labelKey: "research", fallback: "Research", to: "/research-terminal", icon: Search },
  { labelKey: "academy", fallback: "Academy", to: "/academy", icon: GraduationCap },
  { labelKey: "myVeto", fallback: "My VETO", to: "/portfolio", icon: Wallet },
];

/**
 * Four daily mobile actions + More. A personal account/risk destination
 * deserves a permanent slot; Research and Academy remain one tap away
 * in the fully accessible drawer. This derives from PRIMARY_NAV to prevent
 * route drift between mobile and desktop.
 */
export const MOBILE_PRIMARY_NAV: NavItem[] =
  [PRIMARY_NAV[0], PRIMARY_NAV[1], PRIMARY_NAV[2], PRIMARY_NAV[5]]
    .filter((item): item is NavItem => Boolean(item));

/** Public shell is intentionally smaller than the authenticated workspace. */
export const PUBLIC_NAV: NavItem[] = [
  { labelKey: "markets", fallback: "Markets", to: "/markets", icon: LineChart },
  { labelKey: "godsEye", fallback: "VETO Eye", to: "/eye", icon: Eye },
  { labelKey: "research", fallback: "Research", to: "/research-terminal", icon: Search },
  { labelKey: "academy", fallback: "Academy", to: "/academy", icon: GraduationCap },
];

/**
 * Contextual workspaces stay available, but they are no longer peers of the
 * the core primary destinations.
 */
export const SECONDARY_NAV: NavItem[] = [
  { labelKey: "botControl", fallback: "Agent", to: "/bots", icon: Bot },
  { labelKey: "paperTrading", fallback: "Paper Trading", to: "/paper-trading", icon: FlaskConical },
  { labelKey: "exploreSystem", fallback: "Explore VETO", to: "/explore", icon: Compass },
  { labelKey: "researchMission", fallback: "Research Lab", to: "/research-ops", icon: FlaskConical },
  { labelKey: "alphaFactory", fallback: "Alpha Factory", to: "/alpha-factory", icon: Beaker },
  { labelKey: "researchDiscovery", fallback: "Discovery Engine", to: "/research-discovery", icon: FlaskConical },
  { labelKey: "researchProspective", fallback: "Prospective Study", to: "/research-prospective", icon: Beaker },
  { labelKey: "riskGate", fallback: "Risk", to: "/risk", icon: ShieldAlert },
  { labelKey: "execution", fallback: "Trade Review", to: "/terminal", icon: Terminal },
  { labelKey: "journal", fallback: "Journal", to: "/journal", icon: BookOpen },
  { labelKey: "casebook", fallback: "Casebook", to: "/casebook", icon: Bookmark },
  { labelKey: "fio", fallback: "FIO", to: "/fio", icon: BrainCircuit },
  { labelKey: "alerts", fallback: "Alerts", to: "/alerts", icon: Bell },
  { labelKey: "performance", fallback: "Outcomes", to: "/analytics", icon: Activity },
  { labelKey: "decisionMemory", fallback: "Decision Memory", to: "/behavior-memory", icon: History },
];

/**
 * Specialist evidence and configuration surfaces live behind one disclosure.
 * Enterprise/operator routes intentionally do not appear in global navigation;
 * their own server-side membership checks remain authoritative and deep links
 * continue to work for entitled users.
 */
export const ADVANCED_NAV: NavItem[] = [
  { labelKey: "dataSources", fallback: "Data Sources", to: "/connections", icon: Plug },
  { labelKey: "runtime", fallback: "System Health", to: "/runtime", icon: RadioTower },
  { labelKey: "modelGovernance", fallback: "Models", to: "/models", icon: FlaskConical },
  { labelKey: "account", fallback: "Exchange Account", to: "/account", icon: Link2 },
  { labelKey: "myVeto", fallback: "My VETO", to: "/profile", icon: UserRound },
  { labelKey: "orderFlow", fallback: "Order Flow", to: "/flow", icon: RadioTower },
  { labelKey: "decisionNetwork", fallback: "Decision Network", to: "/network", icon: Network },
  { labelKey: "strategyPlaybooks", fallback: "Strategy Playbooks", to: "/playbooks", icon: BookOpenCheck },
  { labelKey: "opportunity", fallback: "Opportunity", to: "/discover", icon: Compass },
  { labelKey: "behavior", fallback: "Behavior", to: "/behavior", icon: Brain },
  { labelKey: "growth", fallback: "Growth Funnel", to: "/growth", icon: ChartNoAxesCombined },
  { labelKey: "edgeLab", fallback: "Edge Lab", to: "/edge-lab", icon: Beaker },
  { labelKey: "rules", fallback: "Rules", to: "/automations", icon: Workflow },
  { labelKey: "vetoAi", fallback: "VETO AI", to: "/ai", icon: Sparkles },
];

export const FOOTER_NAV: NavItem[] = [
  { labelKey: "settings", fallback: "Settings", to: "/settings", icon: Settings },
];
