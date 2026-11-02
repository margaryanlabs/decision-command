import { VetoAppearanceToggle } from "@/components/system/veto-appearance-toggle";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  Brain,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Languages,
  LogIn,
  Layers3,
  Menu,
  Search,
  UserRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Wordmark, VetoMark } from "@/components/shared/logo";
import {
  ADVANCED_NAV,
  FOOTER_NAV,
  PRIMARY_NAV,
  MOBILE_PRIMARY_NAV,
  PUBLIC_NAV,
  SECONDARY_NAV,
  type NavItem,
} from "@/components/shell/nav";
import { TOOL_GROUPS, matchesWorkspacePath, primaryVetoDestination, resolveVetoSpace, resolveWorkspaceMode } from "@/domain/veto-workspace-taxonomy";
import { CommandPalette } from "@/components/shell/command-palette";
import { GroundedAssistant } from "@/components/ai/grounded-assistant";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { useVetoShellSession } from "@/components/system/veto-shell-session";
import { LOCALE_OPTIONS, type Locale, useI18n } from "@/lib/i18n";
import { GlobalDecisionStrip } from "@/components/command/global-decision-strip";
import { AssetScopeSelect } from "@/components/system/unified-asset-scope";
import { PlanAccessBadge } from "@/components/system/plan-access-badge";
import "./veto-terminal-surface.css";
import "./veto-command-agent-workflow.css";
import "./veto-markets-eye-desk.css";
import "./veto-capital-outcomes-desk.css";
import "./veto-shell-final-polish.css";
import "./veto-unified-noir.css";

const TOOL_NAV = [...SECONDARY_NAV, ...ADVANCED_NAV];
// Languages other than EN/RU currently fall back to English on many screens.
function localeSelectLabel(code: Locale, label: string): string {
  return code === "en" || code === "ru" ? label : `${label} · preview`;
}

const BUILD_SHA = import.meta.env.VITE_GIT_SHA?.trim().slice(0, 7) ?? "";
const RELEASE = import.meta.env.VITE_VETO_RELEASE?.trim() ?? "";
const DEPLOY_ENV = import.meta.env.VITE_DEPLOY_ENV?.trim() ?? "";
const BUILD_AT = import.meta.env.VITE_BUILD_AT?.trim() ?? "";

/** Bottom tabs have shorter visible captions; full locale label stays in aria-label. */
const MOBILE_TAB_CAPTIONS: Readonly<Record<string, { ru: string; en: string }>> = {
  "/app": { ru: "Сейчас", en: "Now" },
  "/markets": { ru: "Рынки", en: "Markets" },
  "/eye": { ru: "Eye", en: "Eye" },
  "/research-terminal": { ru: "Наука", en: "Research" },
  "/academy": { ru: "Учёба", en: "Academy" },
  "/portfolio": { ru: "Мой VETO", en: "My VETO" },
};

function compactMobileTabLabel(to: string, locale: Locale, fullLabel: string): string {
  const caption = MOBILE_TAB_CAPTIONS[to];
  return caption && (locale === "ru" || locale === "en") ? caption[locale] : fullLabel;
}

function BuildStamp() {
  const parts = [RELEASE, BUILD_SHA ? `build ${BUILD_SHA}` : "local build", DEPLOY_ENV].filter(
    Boolean,
  );
  return (
    <span
      className="mt-1 block truncate font-mono text-[9px] uppercase tracking-[.09em] text-muted-foreground/65"
      title={BUILD_AT ? `${parts.join(" · ")} · ${BUILD_AT}` : parts.join(" · ")}
    >
      {parts.join(" · ")}
    </span>
  );
}

function NavLink({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  const { t } = useI18n();
  const label = t(item.labelKey) || item.fallback;
  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      className={cn(
        "veto-nav-item group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] text-sidebar-foreground/72 transition-all duration-200 hover:bg-white/[.045] hover:text-foreground",
        collapsed && "justify-center px-0",
      )}
      activeProps={{
        className:
          "bg-white/[.055] text-foreground font-medium shadow-[inset_2px_0_0_var(--primary),0_8px_24px_rgba(0,0,0,.12)]",
        "aria-current": "page",
      }}
    >
      <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-transparent transition group-hover:border-white/[.05] group-hover:bg-white/[.025]">
        <item.icon className="size-[14px] shrink-0 transition-transform duration-200 group-hover:scale-105" />
      </span>
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );
}

function SidebarBody({
  collapsed,
  authenticated,
  onNavigate,
  onExpand,
  runtimeStatus,
}: {
  collapsed: boolean;
  authenticated: boolean;
  onNavigate?: (() => void) | undefined;
  onExpand?: (() => void) | undefined;
  runtimeStatus: "LIVE" | "DEGRADED" | "OFFLINE";
}) {
  const { locale, setLocale, t } = useI18n();
  const groupIdPrefix = useId();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const toolPath = pathname === "/gods-eye" ? "/eye" : pathname;
  const activeToolGroup = TOOL_GROUPS.find((group) =>
    group.paths.some((route) => matchesWorkspacePath(toolPath, route)),
  );
  const [toolsOpen, setToolsOpen] = useState(Boolean(activeToolGroup));
  const [expandedGroup, setExpandedGroup] = useState<string | null>(activeToolGroup?.id ?? null);
  useEffect(() => {
    // Highlight the correct group for both desktop and mobile deep links.
    if (activeToolGroup) {
      setToolsOpen(true);
      setExpandedGroup(activeToolGroup.id);
    }
  }, [activeToolGroup]);
  const primaryItems = authenticated ? PRIMARY_NAV : PUBLIC_NAV;
  return (
    <nav className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-2.5 py-5">
      <div className="space-y-1">
        {!collapsed && (
          <p className="label-xs px-3 pb-1.5">
            {authenticated
              ? locale === "ru"
                ? "ОСНОВНОЕ"
                : "PRIMARY"
              : locale === "ru"
                ? "ПУБЛИЧНО"
                : "PUBLIC"}
          </p>
        )}
        {primaryItems.map((i) => (
          <NavLink key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
        {!authenticated && (
          <Link
            to="/system-status"
            onClick={onNavigate}
            className="veto-nav-item flex min-h-11 items-center gap-3 rounded-lg px-3 text-[13px] text-sidebar-foreground/75 hover:bg-white/[.045] hover:text-foreground"
          >
            <span className="grid size-7 shrink-0 place-items-center"><Layers3 className="size-[14px]" aria-hidden="true" /></span>
            {!collapsed && (locale === "ru" ? "Состояние данных" : "Source status")}
          </Link>
        )}
      </div>

      {authenticated && collapsed ? (
        <button
          type="button"
          onClick={() => {
            setToolsOpen(true);
            onExpand?.();
          }}
          aria-label={locale === "ru" ? "Показать рабочие пространства VETO" : "Expand VETO tools"}
          title={locale === "ru" ? "Рабочие пространства" : "Workspaces"}
          className="veto-ds-collapsed-tools mx-auto grid min-h-11 w-11 place-items-center rounded-xl border border-white/[.08] bg-white/[.025] text-muted-foreground hover:border-primary/30 hover:text-foreground"
        >
          <Layers3 className="size-4" aria-hidden="true" />
        </button>
      ) : null}

      {authenticated && !collapsed ? (
        <div className="space-y-1 border-t border-white/[.06] pt-3">
          <button
            type="button"
            onClick={() => setToolsOpen((value) => !value)}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground transition hover:bg-white/[.03] hover:text-foreground"
            aria-expanded={toolsOpen}
          >
            <span>{locale === "ru" ? "Специализированные инструменты" : "Specialist tools"}</span>
            <ChevronDown
              className={cn("size-3.5 transition-transform", toolsOpen && "rotate-180")}
            />
          </button>
          {toolsOpen ? (
            <div className="mt-1 space-y-3 rounded-xl border border-white/[.06] bg-black/30 p-2">
              {TOOL_GROUPS.map((group, groupIndex) => {
                const items = TOOL_NAV.filter((item) =>
                  group.paths.some((path) => path === item.to),
                );
                if (!items.length) return null;
                return (
                  <div
                    key={group.en}
                    className={groupIndex ? "border-t border-white/[.06] pt-2" : ""}
                  >
                    <button
                      type="button"
                      aria-expanded={expandedGroup === group.id}
                      aria-controls={`${groupIdPrefix}-veto-tool-group-${group.id}`}
                      onClick={() => setExpandedGroup((open) => open === group.id ? null : group.id)}
                      className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-[10px] font-semibold uppercase tracking-[.10em] text-muted-foreground transition hover:bg-white/[.035] hover:text-foreground"
                    >
                      <span>{locale === "ru" ? group.ru : group.en}</span>
                      <span className="flex items-center gap-2">
                        <span className="font-mono text-[9px] tracking-normal text-muted-foreground/65">{items.length}</span>
                        <ChevronDown className={cn("size-3.5 transition-transform", expandedGroup === group.id && "rotate-180")} aria-hidden="true" />
                      </span>
                    </button>
                    <div id={`${groupIdPrefix}-veto-tool-group-${group.id}`} className="space-y-1" hidden={expandedGroup !== group.id}>
                      {items.map((i) => (
                        <NavLink key={i.to} item={i} collapsed={false} onNavigate={onNavigate} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="px-3 py-1 text-[10px] leading-4 text-muted-foreground/70">
              {locale === "ru"
                ? "Откройте нужную группу: сделки, разведка, исследования, результаты или система."
                : "Open the relevant group: trade, intelligence, research, outcomes or system."}
            </p>
          )}
        </div>
      ) : null}

      <div className="mt-auto space-y-1">
        {authenticated
          ? FOOTER_NAV.map((i) => (
              <NavLink key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate} />
            ))
          : null}
        <Link
          to={authenticated ? "/runtime" : "/markets"}
          title={collapsed ? `VETO runtime: ${runtimeStatus}` : undefined}
          className={cn(
            "veto-source-authority veto-ds-runtime-link mt-4 flex items-center gap-2.5 rounded-xl border border-white/[.075] bg-black p-3 transition-colors hover:border-white/[.16]",
            collapsed && "justify-center p-2",
          )}
        >
          <span
            className={cn(
              "relative grid size-8 shrink-0 place-items-center rounded-xl border text-[10px] font-bold",
              runtimeStatus === "LIVE"
                ? "border-pos/25 bg-pos/[.055] text-pos"
                : runtimeStatus === "DEGRADED"
                  ? "border-warn/25 bg-warn/[.055] text-warn"
                  : "border-white/[.12] bg-white/[.025] text-muted-foreground",
            )}
          >
            <span className="absolute inset-1 rounded-full border border-current/15" aria-hidden="true" />
            V
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    runtimeStatus === "LIVE" ? "bg-pos" : runtimeStatus === "DEGRADED" ? "bg-warn" : "bg-muted-foreground",
                  )}
                  aria-hidden="true"
                />
                {locale === "ru" ? "Система" : "System"} · {runtimeStatus}
              </span>
              <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
                {locale === "ru"
                  ? "Актуальность источников проверяйте отдельно"
                  : "Verify each market feed separately"}
              </span>
            </span>
          )}
        </Link>
        {!collapsed && (
          <label className="mt-2 flex min-h-11 items-center gap-2 rounded-xl border border-white/[.09] bg-black px-3 text-xs text-muted-foreground">
            <Languages aria-hidden="true" className="size-4 shrink-0" />
            <span className="sr-only">{t("language")}</span>
            <select
              aria-label={t("language")}
              value={locale}
              onChange={(event) => setLocale(event.target.value as Locale)}
              className="min-h-11 min-w-0 flex-1 cursor-pointer bg-transparent text-xs font-medium text-foreground outline-none"
            >
              {LOCALE_OPTIONS.map((option) => (
                <option key={option.code} value={option.code} className="bg-black text-white">
                  {localeSelectLabel(option.code, option.label)}
                </option>
              ))}
            </select>
          </label>
        )}
        {!collapsed && locale !== "en" && locale !== "ru" ? (
          <p className="px-3 text-[10px] leading-4 text-muted-foreground" role="status">
            Preview language: untranslated sections appear in English.
          </p>
        ) : null}
      </div>
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const auth = useVetoShellSession();
  const authenticated = auth.authenticated;
  const homeTo = authenticated ? "/app" : "/markets";
  // NOW, Markets, Eye and My VETO are the four daily mobile shortcuts.
  // Research, Academy and specialists stay reachable in the full drawer.
  const mobileTabs = authenticated ? MOBILE_PRIMARY_NAV : PUBLIC_NAV;
  const activePrimaryDestination = primaryVetoDestination(pathname);
  const mobileMoreActive = authenticated && !mobileTabs.some((tab) =>
    tab.to === activePrimaryDestination,
  );
  const { t, locale, setLocale } = useI18n();
  // Asset and private Eye detail routes inherit their parent desk labels.
  const labelPath = pathname.startsWith("/asset/") ? "/markets" : pathname === "/gods-eye" ? "/eye" : pathname;
  const currentNav = [
    ...PRIMARY_NAV,
    ...PUBLIC_NAV,
    ...SECONDARY_NAV,
    ...ADVANCED_NAV,
    ...FOOTER_NAV,
  ]
    .filter((item) => matchesWorkspacePath(labelPath, item.to))
    .sort((a, b) => b.to.length - a.to.length)[0];
  const currentLabel = currentNav ? t(currentNav.labelKey) || currentNav.fallback : "VETO";
  const mode = resolveWorkspaceMode(pathname, authenticated);
  const modeLabel =
    locale === "ru"
      ? (
          {
            public: "ПУБЛИЧНО",
            decision: "РЕШЕНИЕ",
            market: "РЫНОК",
            capital: "КАПИТАЛ",
            learn: "ПАМЯТЬ",
            research: "ИССЛЕДОВАНИЕ",
            system: "СИСТЕМА",
            account: "КАБИНЕТ",
            operations: "ОПЕРАЦИИ",
          } as const
        )[mode]
      : mode.toUpperCase();
  // The visual identity follows the six main spaces. Specialist/system
  // pages keep their true runtime/security context, never a false NOW label.
  const spaceLabel = locale === "ru"
    ? ({
        now: "VETO NOW", markets: "РЫНКИ", eye: "VETO EYE",
        research: "ИССЛЕДОВАНИЯ", academy: "АКАДЕМИЯ", "my-veto": "МОЙ VETO",
      } as const)[resolveVetoSpace(pathname)]
    : resolveVetoSpace(pathname).toUpperCase().replace("-", " ");
  const runtime = useRuntimeHealth();
  const runtimeClass =
    runtime.effective === "LIVE"
      ? "border-white/[.12] bg-white/[.025] text-foreground"
      : runtime.effective === "DEGRADED"
        ? "border-warn/20 bg-warn/[.035] text-warn"
        : "border-primary/25 bg-primary/[.055] text-primary";
  return (
    <div
      className="veto-client-shell relative flex min-h-screen w-full overflow-x-hidden bg-background"
      data-workspace-mode={mode}
      data-authenticated={authenticated ? "true" : "false"}
      data-sidebar={collapsed ? "collapsed" : "expanded"}
      data-veto-space={resolveVetoSpace(pathname)}
    >
      <a className="veto-skip-link" href="#veto-main-content">
        {locale === "ru" ? "Перейти к содержимому" : "Skip to main content"}
      </a>
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        authenticated={authenticated}
      />
      <aside
        className={cn(
          "veto-sidebar sticky top-0 z-20 hidden h-screen shrink-0 flex-col border-r border-white/[.07] bg-black/95 backdrop-blur-2xl transition-[width] duration-300 lg:flex",
          collapsed ? "w-[76px]" : "w-[264px]",
        )}
      >
        <div
          className={cn(
            "flex h-[76px] items-center border-b border-white/[.07] px-4",
            collapsed && "justify-center px-0",
          )}
        >
          <Link to={homeTo} className="min-w-0 transition-opacity hover:opacity-85">
            {collapsed ? (
              <VetoMark />
            ) : (
              <span className="block min-w-0">
                <Wordmark size="sm" />
                <BuildStamp />
              </span>
            )}
          </Link>
        </div>
        <SidebarBody
          collapsed={collapsed}
          authenticated={authenticated}
          runtimeStatus={runtime.effective}
          onExpand={() => setCollapsed(false)}
        />
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="flex h-12 items-center justify-center gap-2 border-t border-white/[.07] text-[10px] uppercase tracking-[.14em] text-muted-foreground transition hover:bg-white/[.025] hover:text-foreground"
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
        <header className="veto-topbar veto-commandbar sticky top-0 z-30 flex h-[76px] items-center gap-3 border-b border-white/[.07] bg-black/90 px-3 backdrop-blur-2xl sm:px-5 lg:px-7">
          <Sheet open={mobileNav} onOpenChange={setMobileNav}>
            <SheetTrigger aria-label={locale === "ru" ? "Открыть навигацию" : "Open navigation"} className="veto-mobile-menu grid size-10 shrink-0 place-items-center rounded-xl border border-white/[.09] bg-black lg:hidden">
              <Menu className="size-4" />
            </SheetTrigger>
            <SheetContent side="left" className="veto-mobile-drawer flex h-[100dvh] w-[min(90vw,320px)] flex-col overflow-hidden border-white/[.07] bg-black p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="flex h-[76px] shrink-0 items-center border-b border-white/[.07] pl-4 pr-12">
                <span className="min-w-0">
                  <Wordmark size="sm" />
                  <BuildStamp />
                </span>
              </div>
              <SidebarBody
                collapsed={false}
                authenticated={authenticated}
                runtimeStatus={runtime.effective}
                onNavigate={() => setMobileNav(false)}
              />
            </SheetContent>
          </Sheet>
          <Link to={homeTo} className="veto-mobile-brand shrink-0 lg:hidden" aria-label="VETO">
            <VetoMark />
          </Link>
          <div className="hidden min-w-[132px] flex-col lg:flex">
            <span className="text-[8px] font-semibold uppercase tracking-[.16em] text-muted-foreground/70">
              {activePrimaryDestination ? spaceLabel : modeLabel}
            </span>
            <strong className="mt-0.5 break-words text-[12px] font-medium leading-4 text-foreground/90">
              {currentLabel}
            </strong>
          </div>
          <button
            onClick={() => setPaletteOpen(true)}
            className="veto-command-search hidden h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/[.09] bg-black px-3 text-left text-sm text-muted-foreground transition hover:border-white/[.16] hover:text-foreground lg:flex lg:max-w-2xl"
          >
            <Search className="size-4" />
            <span className="truncate">{t("search")}</span>
            <kbd className="num veto-search-shortcut ml-auto hidden rounded-md border border-white/[.08] bg-black px-1.5 py-0.5 text-[9px] sm:block">
              Ctrl / ⌘ K
            </kbd>
          </button>
          <div className="veto-command-actions ml-auto flex min-w-0 shrink-0 items-center gap-2">
            <VetoAppearanceToggle />
            <div className="veto-mobile-asset lg:hidden"><AssetScopeSelect compact /></div>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label={t("search")}
              className="veto-mobile-search grid size-10 shrink-0 place-items-center rounded-xl border border-white/[.09] bg-black text-muted-foreground lg:hidden"
            >
              <Search className="size-4" />
            </button>
            <div className="hidden lg:block"><AssetScopeSelect compact /></div>
            <div className="hidden lg:block"><PlanAccessBadge compact /></div>
            <label className="hidden min-h-10 items-center gap-1 rounded-xl border border-white/[.09] bg-black px-2 text-muted-foreground transition hover:text-foreground lg:flex">
              <Languages aria-hidden="true" className="size-3.5 shrink-0" />
              <select
                aria-label={t("language")}
                value={locale}
                onChange={(event) => setLocale(event.target.value as Locale)}
                className="min-h-10 max-w-20 cursor-pointer bg-transparent text-xs font-semibold text-foreground outline-none"
              >
                {LOCALE_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code} className="bg-black text-white">
                    {option.short} · {localeSelectLabel(option.code, option.label)}
                  </option>
                ))}
              </select>
            </label>
            {authenticated ? (
              <>
                <Link
                  to="/runtime"
                  title={runtime.current?.detail ?? `System: ${runtime.effective}`}
                  className={cn(
                    "hidden items-center gap-2 rounded-full border px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[.12em] md:flex",
                    runtimeClass,
                  )}
                >
                  <span className="size-1.5 rounded-full bg-current shadow-[0_0_10px_currentColor]" />
                  VETO {runtime.effective}
                </Link>
                <Link
                  to="/alerts"
                  aria-label="Observed alerts"
                  className="hidden size-9 place-items-center rounded-xl border border-white/[.09] bg-black transition hover:border-white/[.16] lg:grid"
                >
                  <Bell className="size-4" />
                </Link>
                <Sheet open={aiOpen} onOpenChange={setAiOpen}>
                  <SheetTrigger
                    aria-label={locale === "ru" ? "Открыть VETO AI" : "Open VETO AI"}
                    className="hidden size-9 place-items-center rounded-xl border border-primary/25 bg-primary/[.08] text-primary shadow-[0_0_28px_rgba(255,85,61,.075)] transition hover:bg-primary/[.12] lg:grid"
                  >
                    <Brain className="size-4" />
                  </SheetTrigger>
                  <SheetContent
                    side="right"
                    className="flex w-[min(96vw,760px)] flex-col border-white/[.07] bg-black p-0 sm:max-w-[760px]"
                  >
                    <SheetTitle className="sr-only">VETO AI</SheetTitle>
                    <div className="flex h-[68px] shrink-0 items-center justify-between border-b border-white/[.07] px-4 sm:px-5">
                      <div>
                        <div className="veto-eyebrow">VETO AI</div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {locale === "ru"
                            ? "Grounded в текущем состоянии VETO"
                            : "Grounded in current VETO state"}
                        </div>
                      </div>
                      <Link
                        to="/ai"
                        search={{ q: undefined }}
                        onClick={() => setAiOpen(false)}
                        className="text-[10px] font-semibold uppercase tracking-[.12em] text-primary hover:underline"
                      >
                        {locale === "ru" ? "Полный экран" : "Full screen"}
                      </Link>
                    </div>
                    <div className="min-h-0 flex-1 overflow-hidden p-3 sm:p-4">
                      <GroundedAssistant compact />
                    </div>
                  </SheetContent>
                </Sheet>
                <Link
                  to="/profile"
                  aria-label={locale === "ru" ? "Открыть аккаунт" : "Open account"}
                  className="grid size-9 place-items-center rounded-xl border border-white/[.09] bg-black text-muted-foreground transition hover:border-white/[.16] hover:text-foreground"
                >
                  <UserRound className="size-4" />
                </Link>
              </>
            ) : (
              <Link
                to="/auth"
                search={{ mode: "signin", next: "/app" }}
                aria-label={locale === "ru" ? "Войти в VETO" : "Sign in to VETO"}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-primary/25 bg-primary/[.08] px-3 text-[10px] font-semibold uppercase tracking-[.08em] text-primary transition hover:bg-primary/[.12]"
              >
                <LogIn className="size-3.5" />
                <span className="hidden sm:inline">{locale === "ru" ? "Войти" : "Sign in"}</span>
              </Link>
            )}
          </div>
        </header>
        {/* /app already owns a dedicated observed decision header + hero.
            Retain the strip in other desks, not two competing verdicts on Command. */}
        {authenticated && mode !== "account" && mode !== "operations" && pathname !== "/app" ? (
          <GlobalDecisionStrip />
        ) : null}
        <main id="veto-main-content" tabIndex={-1} className="veto-workspace min-w-0 flex-1 px-3 pb-24 pt-4 sm:px-5 lg:px-7 lg:pb-10 lg:pt-6">
          {children}
        </main>
        <nav
          className={cn(
            "veto-mobile-nav fixed inset-x-0 bottom-0 z-40 grid border-t border-white/[.08] bg-black/96 backdrop-blur-2xl lg:hidden",
            authenticated ? "grid-cols-5" : "grid-cols-4",
          )}
          aria-label={locale === "ru" ? "Основная навигация" : "Primary navigation"}
        >
          {mobileTabs.map((tab) => {
            const active = tab.to === activePrimaryDestination;
            const label = t(tab.labelKey) || tab.fallback;
            return (
              <Link
                key={tab.to}
                to={tab.to}
                aria-label={label}
                // A parent space can be visually active for /asset/BTC or /bots,
                // but it is not literally the current URL for screen readers.
                aria-current={matchesWorkspacePath(pathname, tab.to) ? "page" : undefined}
                data-space-active={active ? "true" : undefined}
                className={cn(
                  "relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[9px] uppercase tracking-[.06em]",
                  active ? "text-primary" : "text-foreground/60",
                )}
              >
                {active && (
                  <span className="absolute inset-x-5 top-0 h-px bg-primary shadow-[0_0_12px_var(--primary)]" />
                )}
                <tab.icon className="size-5 shrink-0" />
                <span className="max-w-full truncate">{compactMobileTabLabel(tab.to, locale, label)}</span>
              </Link>
            );
          })}
          {authenticated ? (
            <button
              type="button"
              onClick={() => setMobileNav(true)}
              aria-label={locale === "ru" ? "Открыть все разделы VETO" : "Open all VETO workspaces"}
              aria-expanded={mobileNav}
              data-current={mobileMoreActive ? "true" : "false"}
              className={cn(
                "veto-mobile-more relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[9px] uppercase tracking-[.06em]",
                mobileMoreActive ? "text-primary" : "text-foreground/60",
              )}
            >
              {mobileMoreActive && (
                <span className="absolute inset-x-5 top-0 h-px bg-primary shadow-[0_0_12px_var(--primary)]" />
              )}
              <Layers3 className="size-5 shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate">{locale === "ru" ? "Ещё" : "More"}</span>
            </button>
          ) : null}
        </nav>
      </div>
    </div>
  );
}
