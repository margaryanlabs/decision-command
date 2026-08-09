import { Activity, Bell, BookOpen, Brain, Compass, Gauge, LayoutDashboard, LineChart, Link2, Plug, RadioTower, Settings, ShieldAlert, Sparkles, Terminal, Wallet, Workflow } from "lucide-react";

export interface NavItem { labelKey: string; fallback: string; to: string; icon: typeof Gauge; }

export const PRIMARY_NAV: NavItem[] = [
  { labelKey: "command", fallback: "Command", to: "/app", icon: LayoutDashboard },
  { labelKey: "markets", fallback: "Markets", to: "/markets", icon: LineChart },
  { labelKey: "execution", fallback: "Execution", to: "/terminal", icon: Terminal },
  { labelKey: "opportunity", fallback: "Opportunity", to: "/discover", icon: Compass },
  { labelKey: "orderFlow", fallback: "Order Flow", to: "/flow", icon: RadioTower },
  { labelKey: "portfolio", fallback: "Portfolio", to: "/portfolio", icon: Wallet },
  { labelKey: "riskGate", fallback: "Risk Gate", to: "/risk", icon: ShieldAlert },
  { labelKey: "journal", fallback: "Journal", to: "/journal", icon: BookOpen },
  { labelKey: "behavior", fallback: "Behavior", to: "/behavior", icon: Brain },
  { labelKey: "performance", fallback: "Performance", to: "/analytics", icon: Activity },
  { labelKey: "vetoAi", fallback: "VETO AI", to: "/ai", icon: Sparkles },
];

export const SECONDARY_NAV: NavItem[] = [
  { labelKey: "account", fallback: "Account", to: "/account", icon: Link2 },
  { labelKey: "alerts", fallback: "Alerts", to: "/alerts", icon: Bell },
  { labelKey: "rules", fallback: "Rules", to: "/automations", icon: Workflow },
  { labelKey: "dataSources", fallback: "Data Sources", to: "/connections", icon: Plug },
];

export const FOOTER_NAV: NavItem[] = [{ labelKey: "settings", fallback: "Settings", to: "/settings", icon: Settings }];
