import { Activity, Bell, BookOpen, Brain, Compass, Gauge, LayoutDashboard, LineChart, Link2, Plug, RadioTower, Settings, ShieldAlert, Sparkles, Terminal, Wallet, Workflow } from "lucide-react";

export interface NavItem { label: string; to: string; icon: typeof Gauge; }

export const PRIMARY_NAV: NavItem[] = [
  { label: "Command", to: "/app", icon: LayoutDashboard },
  { label: "Markets", to: "/markets", icon: LineChart },
  { label: "Execution", to: "/terminal", icon: Terminal },
  { label: "Opportunity", to: "/discover", icon: Compass },
  { label: "Order Flow", to: "/flow", icon: RadioTower },
  { label: "Portfolio", to: "/portfolio", icon: Wallet },
  { label: "Risk Gate", to: "/risk", icon: ShieldAlert },
  { label: "Journal", to: "/journal", icon: BookOpen },
  { label: "Behavior", to: "/behavior", icon: Brain },
  { label: "Performance", to: "/analytics", icon: Activity },
  { label: "VETO AI", to: "/ai", icon: Sparkles },
];

export const SECONDARY_NAV: NavItem[] = [
  { label: "Account", to: "/account", icon: Link2 },
  { label: "Alerts", to: "/alerts", icon: Bell },
  { label: "Rules", to: "/automations", icon: Workflow },
  { label: "Data Sources", to: "/connections", icon: Plug },
];

export const FOOTER_NAV: NavItem[] = [{ label: "Settings", to: "/settings", icon: Settings }];
