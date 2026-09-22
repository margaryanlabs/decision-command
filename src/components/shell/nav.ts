import {
  Activity,
  Bell,
  Beaker,
  BookOpen,
  BookOpenCheck,
  Bot,
  Brain,
  BrainCircuit,
  Building2,
  ChartNoAxesCombined,
  CircleDollarSign,
  ClipboardList,
  Compass,
  Eye,
  FileCheck2,
  FlaskConical,
  Gauge,
  History,
  LayoutDashboard,
  LineChart,
  Link2,
  ListTodo,
  Network,
  Plug,
  RadioTower,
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

/** Core navigation: the normal user should understand this in one glance. */
export const PRIMARY_NAV: NavItem[] = [
  { labelKey: "command", fallback: "Decision", to: "/app", icon: LayoutDashboard },
  { labelKey: "godsEye", fallback: "God’s Eye", to: "/gods-eye", icon: Eye },
  { labelKey: "markets", fallback: "Markets", to: "/markets", icon: LineChart },
  { labelKey: "vetoAi", fallback: "VETO AI", to: "/ai", icon: Sparkles },
  { labelKey: "portfolio", fallback: "Portfolio", to: "/portfolio", icon: Wallet },
  { labelKey: "riskGate", fallback: "Risk", to: "/risk", icon: ShieldAlert },
];

/** Workspaces used to move from a market decision into action and review. */
export const SECONDARY_NAV: NavItem[] = [
  { labelKey: "execution", fallback: "Trade Review", to: "/terminal", icon: Terminal },
  { labelKey: "fio", fallback: "FIO", to: "/fio", icon: BrainCircuit },
  { labelKey: "journal", fallback: "Journal", to: "/journal", icon: BookOpen },
  { labelKey: "alerts", fallback: "Alerts", to: "/alerts", icon: Bell },
  { labelKey: "performance", fallback: "Performance", to: "/analytics", icon: Activity },
  { labelKey: "decisionMemory", fallback: "Decision Memory", to: "/behavior-memory", icon: History },
];

/** Specialist evidence, configuration, operator and enterprise surfaces stay available without cluttering the client path. */
export const ADVANCED_NAV: NavItem[] = [
  { labelKey: "intelligenceAtlas", fallback: "Intelligence Atlas", to: "/intelligence", icon: Network },
  { labelKey: "dataSources", fallback: "Data Sources", to: "/connections", icon: Plug },
  { labelKey: "runtime", fallback: "System Health", to: "/runtime", icon: RadioTower },
  { labelKey: "modelGovernance", fallback: "Models", to: "/models", icon: FlaskConical },
  { labelKey: "account", fallback: "Exchange Account", to: "/account", icon: Link2 },
  { labelKey: "myVeto", fallback: "My VETO", to: "/profile", icon: UserRound },
  { labelKey: "botControl", fallback: "Bot Control", to: "/bots", icon: Bot },
  { labelKey: "orderFlow", fallback: "Order Flow", to: "/flow", icon: RadioTower },
  { labelKey: "operatorToday", fallback: "TODAY", to: "/operator-today", icon: ListTodo },
  { labelKey: "operatorCases", fallback: "Cases", to: "/operator-cases", icon: ClipboardList },
  { labelKey: "operatorPolicyLab", fallback: "Policy Lab", to: "/operator-policy-lab", icon: FlaskConical },
  { labelKey: "operatorExperiments", fallback: "Experiments", to: "/operator-experiments", icon: Beaker },
  { labelKey: "institutionalPilot", fallback: "Institutional Pilot", to: "/pilot", icon: Building2 },
  { labelKey: "pilotOutcomeReport", fallback: "Pilot Outcome Report", to: "/pilot-report", icon: Activity },
  { labelKey: "pilotCommercialReview", fallback: "Pilot Commercial Review", to: "/pilot-commercial", icon: CircleDollarSign },
  { labelKey: "enterpriseContract", fallback: "Enterprise Contract", to: "/enterprise-contract", icon: FileCheck2 },
  { labelKey: "decisionNetwork", fallback: "Decision Network", to: "/network", icon: Network },
  { labelKey: "strategyPlaybooks", fallback: "Strategy Playbooks", to: "/playbooks", icon: BookOpenCheck },
  { labelKey: "opportunity", fallback: "Opportunity", to: "/discover", icon: Compass },
  { labelKey: "behavior", fallback: "Behavior", to: "/behavior", icon: Brain },
  { labelKey: "growth", fallback: "Growth Funnel", to: "/growth", icon: ChartNoAxesCombined },
  { labelKey: "edgeLab", fallback: "Edge Lab", to: "/edge-lab", icon: Gauge },
  { labelKey: "rules", fallback: "Rules", to: "/automations", icon: Workflow },
];

export const FOOTER_NAV: NavItem[] = [
  { labelKey: "settings", fallback: "Settings", to: "/settings", icon: Settings },
];
