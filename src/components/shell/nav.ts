import {
  Activity,
  Bell,
  BookOpen,
  Brain,
  Compass,
  Gauge,
  LayoutDashboard,
  LineChart,
  Link2,
  Plug,
  RadioTower,
  Settings,
  ShieldAlert,
  Sparkles,
  Terminal,
  Wallet,
  Workflow,
} from "lucide-react";

export interface NavItem {
  label: string;
  to: string;
  icon: typeof Gauge;
}

export const PRIMARY_NAV: NavItem[] = [
  { label: "Overview", to: "/app", icon: LayoutDashboard },
  { label: "Markets", to: "/markets", icon: LineChart },
  { label: "Terminal", to: "/terminal", icon: Terminal },
  { label: "Discover", to: "/discover", icon: Compass },
  { label: "Order Flow", to: "/flow", icon: RadioTower },
  { label: "Portfolio", to: "/portfolio", icon: Wallet },
  { label: "Risk", to: "/risk", icon: ShieldAlert },
  { label: "Journal", to: "/journal", icon: BookOpen },
  { label: "Behavior", to: "/behavior", icon: Brain },
  { label: "Analytics", to: "/analytics", icon: Activity },
  { label: "AI Copilot", to: "/ai", icon: Sparkles },
];

export const SECONDARY_NAV: NavItem[] = [
  { label: "Account", to: "/account", icon: Link2 },
  { label: "Alerts", to: "/alerts", icon: Bell },
  { label: "Automations", to: "/automations", icon: Workflow },
  { label: "Connections", to: "/connections", icon: Plug },
];

export const FOOTER_NAV: NavItem[] = [{ label: "Settings", to: "/settings", icon: Settings }];
