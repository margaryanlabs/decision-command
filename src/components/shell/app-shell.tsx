import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  ChevronsLeft,
  ChevronsRight,
  Languages,
  Menu,
  Search,
  Brain,
  ShieldAlert,
  Terminal as TerminalIcon,
  LayoutDashboard,
  LineChart,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Wordmark, VetoMark } from "@/components/shared/logo";
import { FOOTER_NAV, PRIMARY_NAV, SECONDARY_NAV, type NavItem } from "@/components/shell/nav";
import { CommandPalette } from "@/components/shell/command-palette";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { useI18n } from "@/lib/i18n";

function NavLink({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  const { t } = useI18n(),
    label = t(item.labelKey) || item.fallback;
  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] text-sidebar-foreground/72 transition-all duration-200 hover:bg-white/[.04] hover:text-foreground",
        collapsed && "justify-center px-0",
      )}
      activeProps={{
        className:
          "bg-white/[.045] text-foreground font-medium shadow-[inset_2px_0_0_var(--primary)]",
        "aria-current": "page",
      }}
    >
      <item.icon className="size-[15px] shrink-0 transition-transform duration-200 group-hover:scale-105" />
      {!collapsed && <span className="truncate">{label}</span>}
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
  const { t, locale, setLocale } = useI18n();
  return (
    <nav className="flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto px-2.5 py-5">
      <div className="space-y-1">
        {!collapsed && <p className="label-xs px-3 pb-1.5">{t("workspace")}</p>}
        {PRIMARY_NAV.map((i) => (
          <NavLink key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
      </div>
      <div className="space-y-1">
        {!collapsed && <p className="label-xs px-3 pb-1.5">{t("operations")}</p>}
        {SECONDARY_NAV.map((i) => (
          <NavLink key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
      </div>
      <div className="mt-auto space-y-1">
        {FOOTER_NAV.map((i) => (
          <NavLink key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
        <div
          className={cn(
            "mt-4 rounded-2xl border border-white/[.07] bg-white/[.025] p-3 shadow-[inset_0_1px_rgba(255,255,255,.025)]",
            collapsed && "p-2",
          )}
        >
          <div className="flex items-center gap-2.5">
            <span className="relative grid size-8 place-items-center rounded-xl border border-primary/20 bg-primary/[.07] text-[10px] font-bold text-primary">
              <span className="absolute inset-1 rounded-full border border-primary/10 veto-breathe" />
              V
            </span>
            {!collapsed && (
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-xs font-medium">
                  <span className="size-1.5 rounded-full bg-info" />
                  Evidence mode
                </span>
                <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                  multi-venue · observed data only
                </span>
              </span>
            )}
          </div>
        </div>
        {!collapsed && (
          <div className="mt-2 grid grid-cols-2 rounded-xl border border-white/[.07] bg-black/20 p-1">
            <button
              onClick={() => setLocale("en")}
              className={cn(
                "rounded-lg px-2 py-1.5 text-[9px] font-semibold tracking-[.15em]",
                locale === "en" ? "bg-white/[.06] text-foreground" : "text-muted-foreground",
              )}
            >
              EN
            </button>
            <button
              onClick={() => setLocale("ru")}
              className={cn(
                "rounded-lg px-2 py-1.5 text-[9px] font-semibold tracking-[.15em]",
                locale === "ru" ? "bg-white/[.06] text-foreground" : "text-muted-foreground",
              )}
            >
              RU
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
const MOBILE_TABS = [
  { key: "command", to: "/app", icon: LayoutDashboard },
  { key: "markets", to: "/markets", icon: LineChart },
  { key: "execution", to: "/terminal", icon: TerminalIcon },
  { key: "riskGate", to: "/risk", icon: ShieldAlert },
  { key: "vetoAi", to: "/ai", icon: Brain },
];
export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false),
    [paletteOpen, setPaletteOpen] = useState(false),
    [mobileNav, setMobileNav] = useState(false),
    pathname = useRouterState({ select: (s) => s.location.pathname }),
    { t, locale, setLocale } = useI18n(),
    runtime = useRuntimeHealth();
  const runtimeClass =
    runtime.effective === "LIVE"
      ? "border-pos/15 bg-pos/[.04] text-pos"
      : runtime.effective === "DEGRADED"
        ? "border-warn/15 bg-warn/[.04] text-warn"
        : "border-neg/15 bg-neg/[.04] text-neg";
  return (
    <div className="relative flex min-h-screen w-full overflow-x-hidden bg-background before:pointer-events-none before:fixed before:inset-0 before:z-0 before:bg-[radial-gradient(circle_at_72%_0%,rgba(255,85,61,.06),transparent_28%),linear-gradient(rgba(255,255,255,.012)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.012)_1px,transparent_1px)] before:bg-[size:auto,64px_64px,64px_64px]">
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <aside
        className={cn(
          "sticky top-0 z-20 hidden h-screen shrink-0 flex-col border-r border-white/[.065] bg-[#07090b]/96 backdrop-blur-2xl transition-[width] duration-300 lg:flex",
          collapsed ? "w-[72px]" : "w-[258px]",
        )}
      >
        <div
          className={cn(
            "flex h-[72px] items-center border-b border-white/[.06] px-4",
            collapsed && "justify-center px-0",
          )}
        >
          <Link to="/app" className="transition-opacity hover:opacity-80">
            {collapsed ? <VetoMark /> : <Wordmark size="sm" />}
          </Link>
        </div>
        <SidebarBody collapsed={collapsed} />
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="flex h-12 items-center justify-center gap-2 border-t border-white/[.06] text-[10px] uppercase tracking-[.14em] text-muted-foreground transition hover:bg-white/[.025] hover:text-foreground"
        >
          {collapsed ? (
            <ChevronsRight className="size-4" />
          ) : (
            <>
              <ChevronsLeft className="size-4" />
              {locale === "ru" ? "Свернуть" : "Collapse"}
            </>
          )}
        </button>
      </aside>
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[72px] items-center gap-3 border-b border-white/[.065] bg-[#050607]/82 px-3 backdrop-blur-2xl sm:px-5 lg:px-6">
          <Sheet open={mobileNav} onOpenChange={setMobileNav}>
            <SheetTrigger className="grid size-10 place-items-center rounded-xl border border-white/[.08] bg-white/[.02] lg:hidden">
              <Menu className="size-4" />
            </SheetTrigger>
            <SheetContent side="left" className="w-72 border-white/[.07] bg-[#07090b] p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="flex h-[72px] items-center border-b border-white/[.06] px-4">
                <Wordmark size="sm" />
              </div>
              <SidebarBody collapsed={false} onNavigate={() => setMobileNav(false)} />
            </SheetContent>
          </Sheet>
          <Link to="/app" className="lg:hidden">
            <VetoMark />
          </Link>
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/[.075] bg-white/[.025] px-3 text-left text-sm text-muted-foreground transition hover:border-white/[.13] hover:bg-white/[.04] sm:max-w-xl"
          >
            <Search className="size-4" />
            <span className="truncate">{t("search")}</span>
            <kbd className="num ml-auto hidden rounded-md border border-white/[.07] bg-black/20 px-1.5 py-0.5 text-[9px] sm:block">
              ⌘K
            </kbd>
          </button>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setLocale(locale === "en" ? "ru" : "en")}
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-white/[.075] bg-white/[.02] px-2.5 text-[9px] font-semibold tracking-[.14em] text-muted-foreground transition hover:text-foreground sm:flex"
            >
              <Languages className="size-3.5" />
              {locale.toUpperCase()}
            </button>
            <span
              title={
                runtime.current?.detail ??
                `Research champion: ${runtime.current?.research_champion_version ?? "—"}`
              }
              className={cn(
                "hidden items-center gap-2 rounded-full border px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[.12em] md:flex",
                runtimeClass,
              )}
            >
              <span className="size-1.5 rounded-full bg-current" />
              INTELLIGENCE {runtime.effective}
            </span>
            <Link
              to="/alerts"
              aria-label="Observed alerts"
              className="grid size-9 place-items-center rounded-xl border border-white/[.075] bg-white/[.02] transition hover:bg-white/[.04]"
            >
              <Bell className="size-4" />
            </Link>
            <Link
              to="/ai"
              className="grid size-9 place-items-center rounded-xl border border-primary/20 bg-primary/[.065] text-primary shadow-[0_0_24px_rgba(255,85,61,.06)]"
            >
              <Brain className="size-4" />
            </Link>
          </div>
        </header>
        <main className="min-w-0 flex-1 px-3 pb-24 pt-4 sm:px-5 lg:px-6 lg:pb-8 lg:pt-5">
          {children}
        </main>
        <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/[.07] bg-[#050607]/96 backdrop-blur-2xl lg:hidden">
          {MOBILE_TABS.map((tab) => {
            const active =
              pathname === tab.to || (tab.to !== "/app" && pathname.startsWith(tab.to));
            return (
              <Link
                key={tab.to}
                to={tab.to}
                className={cn(
                  "relative flex min-h-16 flex-col items-center justify-center gap-1 text-[8px] uppercase tracking-[.09em]",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                {active && (
                  <span className="absolute inset-x-5 top-0 h-px bg-primary shadow-[0_0_12px_var(--primary)]" />
                )}
                <tab.icon className="size-5" />
                {t(tab.key)}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
