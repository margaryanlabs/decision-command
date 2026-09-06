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

/** Client decision loop. These are the surfaces a normal VETO user should see first. */
export const PRIMARY_NAV: NavItem[] = [
  { labelKey: "command", fallback: "Command", to: "/app", icon: LayoutDashboard },
  { labelKey: "markets", fallback: "Markets", to: "/markets", icon: LineChart },
  { labelKey: "godsEye", fallback: "God’s Eye", to: "/gods-eye", icon: Eye },
  { labelKey: "intelligenceAtlas", fallback: "Intelligence Atlas", to: "/intelligence", icon: Network },
  { labelKey: "riskGate", fallback: "Risk Gate", to: "/risk", icon: ShieldAlert },
  { labelKey: "execution", fallback: "Execution", to: "/terminal", icon: Terminal },
  { labelKey: "portfolio", fallback: "Portfolio", to: "/portfolio", icon: Wallet },
  { labelKey: "botControl", fallback: "Bot Control", to: "/bots", icon: Bot },
  { labelKey: "vetoAi", fallback: "VETO Intelligence", to: "/ai", icon: Sparkles },
  { labelKey: "fio", fallback: "Financial Intelligence Officer", to: "/fio", icon: BrainCircuit },
];

/** Frequently used evidence, account and operating surfaces. */
export const SECONDARY_NAV: NavItem[] = [
  { labelKey: "myVeto", fallback: "My VETO", to: "/profile", icon: UserRound },
  { labelKey: "journal", fallback: "Journal", to: "/journal", icon: BookOpen },
  { labelKey: "decisionMemory", fallback: "Decision Memory", to: "/behavior-memory", icon: History },
  { labelKey: "performance", fallback: "Performance", to: "/analytics", icon: Activity },
  { labelKey: "alerts", fallback: "Alerts", to: "/alerts", icon: Bell },
  { labelKey: "account", fallback: "Exchange Account", to: "/account", icon: Link2 },
  { labelKey: "dataSources", fallback: "Data Sources", to: "/connections", icon: Plug },
  { labelKey: "runtime", fallback: "Runtime", to: "/runtime", icon: RadioTower },
  { labelKey: "modelGovernance", fallback: "Model Governance", to: "/models", icon: FlaskConical },
];

/** Operator, research and enterprise surfaces remain accessible without dominating client navigation. */
export const ADVANCED_NAV: NavItem[] = [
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
