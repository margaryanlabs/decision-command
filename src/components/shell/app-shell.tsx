import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  ChevronsLeft,
  ChevronsRight,
  CircleDot,
  Menu,
  Search,
  Sparkles,
  Brain,
  ShieldAlert,
  Terminal as TerminalIcon,
  LayoutDashboard,
  LineChart,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Wordmark, MoneysetMark } from "@/components/shared/logo";
import { FOOTER_NAV, PRIMARY_NAV, SECONDARY_NAV, type NavItem } from "@/components/shell/nav";
import { CommandPalette } from "@/components/shell/command-palette";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { listAlerts } from "@/lib/providers";

function NavLink({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      className={cn(
        "group flex items-center gap-3 rounded-md px-2.5 py-2 text-sm text-sidebar-foreground/80 transition-colors",
        "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        collapsed && "justify-center px-0",
      )}
      activeProps={{
        className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium",
        "aria-current": "page",
      }}
      activeOptions={{ exact: item.to === "/app" }}
    >
      <item.icon className="size-4 shrink-0" />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}

function SidebarBody({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  return (
    <nav aria-label="Primary" className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-2 py-4">
      <div className="space-y-0.5">
        {!collapsed && <p className="label-xs px-2.5 pb-1.5">Workspace</p>}
        {PRIMARY_NAV.map((i) => (
          <NavLink key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
      </div>
      <div className="space-y-0.5">
        {!collapsed && <p className="label-xs px-2.5 pb-1.5">Operations</p>}
        {SECONDARY_NAV.map((i) => (
          <NavLink key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
      </div>
      <div className="mt-auto space-y-0.5">
        {FOOTER_NAV.map((i) => (
          <NavLink key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
        <div
          className={cn(
            "mt-2 flex items-center gap-2.5 rounded-md border border-hairline bg-surface px-2.5 py-2",
            collapsed && "justify-center px-0",
          )}
        >
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary">
            AV
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium">Demo Trader</span>
              <span className="block truncate text-[11px] text-muted-foreground">Demo environment</span>
            </span>
          )}
        </div>
      </div>
    </nav>
  );
}

const MOBILE_TABS = [
  { label: "Home", to: "/app", icon: LayoutDashboard },
  { label: "Markets", to: "/markets", icon: LineChart },
  { label: "Trade", to: "/terminal", icon: TerminalIcon },
  { label: "Risk", to: "/risk", icon: ShieldAlert },
  { label: "AI", to: "/ai", icon: Sparkles },
];

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const alerts = listAlerts();

  return (
    <div className="flex min-h-screen w-full bg-background">
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-hairline bg-sidebar transition-[width] duration-200 lg:flex",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div className={cn("flex h-14 items-center border-b border-hairline px-3", collapsed && "justify-center px-0")}>
          <Link to="/app" className="min-w-0">
            {collapsed ? <MoneysetMark /> : <Wordmark size="sm" />}
          </Link>
        </div>
        <SidebarBody collapsed={collapsed} />
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex h-10 items-center justify-center gap-2 border-t border-hairline text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
          {!collapsed && "Collapse"}
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-hairline bg-background/85 px-3 backdrop-blur-md sm:px-4">
          <Sheet open={mobileNav} onOpenChange={setMobileNav}>
            <SheetTrigger
              className="grid size-9 place-items-center rounded-md border border-hairline lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="size-4" />
            </SheetTrigger>
            <SheetContent side="left" className="w-64 bg-sidebar p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="flex h-14 items-center border-b border-hairline px-3">
                <Wordmark size="sm" />
              </div>
              <SidebarBody collapsed={false} onNavigate={() => setMobileNav(false)} />
            </SheetContent>
          </Sheet>

          <Link to="/app" className="lg:hidden">
            <MoneysetMark />
          </Link>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-hairline bg-surface px-3 text-left text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:max-w-md"
          >
            <Search className="size-4 shrink-0" />
            <span className="truncate">Search assets, wallets, markets…</span>
            <kbd className="num ml-auto hidden shrink-0 rounded border border-hairline px-1.5 py-0.5 text-[10px] sm:block">
              ⌘K
            </kbd>
          </button>

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-md border border-hairline bg-surface px-2 py-1 text-[11px] text-muted-foreground md:flex">
              <CircleDot className="size-3 text-pos" />
              Demo environment
            </span>
            <Link
              to="/alerts"
              aria-label={`Alerts (${alerts.length})`}
              className="relative grid size-9 place-items-center rounded-md border border-hairline hover:bg-surface-2"
            >
              <Bell className="size-4" />
              <span className="num absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-warn text-[9px] font-bold text-background">
                {alerts.length}
              </span>
            </Link>
            <Link
              to="/ai"
              aria-label="Moneyset AI"
              className="grid size-9 place-items-center rounded-md border border-ai/30 bg-ai/10 text-ai hover:bg-ai/20"
            >
              <Brain className="size-4" />
            </Link>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-3 pt-4 pb-24 sm:px-4 lg:pb-8">{children}</main>

        <nav
          aria-label="Mobile"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-hairline bg-background/95 backdrop-blur-md lg:hidden"
        >
          {MOBILE_TABS.map((t) => {
            const active = pathname === t.to || (t.to !== "/app" && pathname.startsWith(t.to));
            return (
              <Link
                key={t.to}
                to={t.to}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 text-[10px] tracking-wide",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <t.icon className="size-5" />
                {t.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}