import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Bell, ChevronsLeft, ChevronsRight, CircleDot, Languages, Menu, Search, Brain, ShieldAlert, Terminal as TerminalIcon, LayoutDashboard, LineChart } from "lucide-react";
import { cn } from "@/lib/utils";
import { Wordmark, VetoMark } from "@/components/shared/logo";
import { FOOTER_NAV, PRIMARY_NAV, SECONDARY_NAV, type NavItem } from "@/components/shell/nav";
import { CommandPalette } from "@/components/shell/command-palette";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { listAlerts } from "@/lib/providers";
import { useI18n } from "@/lib/i18n";

function NavLink({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const { t } = useI18n();
  const label = t(item.labelKey) || item.fallback;
  return <Link to={item.to} onClick={onNavigate} title={collapsed ? label : undefined} className={cn("group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-sidebar-foreground/64 transition-all duration-200 hover:bg-sidebar-accent hover:text-foreground", collapsed && "justify-center px-0")} activeProps={{ className:"bg-sidebar-accent text-foreground font-medium shadow-[inset_2px_0_0_var(--primary)]", "aria-current":"page" }}><item.icon className="size-4 shrink-0" />{!collapsed && <span className="truncate">{label}</span>}</Link>;
}

function SidebarBody({ collapsed, onNavigate }: { collapsed:boolean; onNavigate?:()=>void }) {
  const { t, locale, setLocale } = useI18n();
  return <nav className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-2.5 py-4">
    <div className="space-y-1">{!collapsed && <p className="label-xs px-3 pb-1">{t("workspace")}</p>}{PRIMARY_NAV.map(i=><NavLink key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate}/>)}</div>
    <div className="space-y-1">{!collapsed && <p className="label-xs px-3 pb-1">{t("operations")}</p>}{SECONDARY_NAV.map(i=><NavLink key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate}/>)}</div>
    <div className="mt-auto space-y-1">
      {FOOTER_NAV.map(i=><NavLink key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate}/>)}
      <div className={cn("mt-3 rounded-xl border border-hairline bg-surface p-2.5",collapsed&&"p-2")}>
        <div className="flex items-center gap-2.5"><span className="grid size-7 place-items-center rounded-lg bg-primary/12 text-[10px] font-bold text-primary">V</span>{!collapsed&&<span className="min-w-0"><span className="block text-xs font-medium">{t("demo")}</span><span className="block truncate text-[10px] text-muted-foreground">Hyperliquid · read only</span></span>}</div>
      </div>
      {!collapsed && <div className="mt-2 grid grid-cols-2 rounded-xl border border-hairline bg-[#09090b] p-1"><button onClick={()=>setLocale("en")} className={cn("rounded-lg px-2 py-1.5 text-[10px] font-semibold tracking-[.12em]",locale==="en"?"bg-surface-3 text-foreground":"text-muted-foreground")}>EN</button><button onClick={()=>setLocale("ru")} className={cn("rounded-lg px-2 py-1.5 text-[10px] font-semibold tracking-[.12em]",locale==="ru"?"bg-surface-3 text-foreground":"text-muted-foreground")}>RU</button></div>}
    </div>
  </nav>;
}

const MOBILE_TABS=[{key:"command",to:"/app",icon:LayoutDashboard},{key:"markets",to:"/markets",icon:LineChart},{key:"execution",to:"/terminal",icon:TerminalIcon},{key:"riskGate",to:"/risk",icon:ShieldAlert},{key:"vetoAi",to:"/ai",icon:Brain}];

export function AppShell({ children }:{children:ReactNode}) {
  const [collapsed,setCollapsed]=useState(false); const [paletteOpen,setPaletteOpen]=useState(false); const [mobileNav,setMobileNav]=useState(false);
  const pathname=useRouterState({select:s=>s.location.pathname}); const alerts=listAlerts(); const { t, locale, setLocale }=useI18n();
  return <div className="relative flex min-h-screen w-full overflow-x-hidden bg-background before:pointer-events-none before:fixed before:inset-0 before:z-0 before:bg-[radial-gradient(circle_at_76%_8%,rgba(255,77,55,.07),transparent_30%),radial-gradient(circle_at_18%_72%,rgba(255,255,255,.025),transparent_28%)]">
    <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen}/>
    <aside className={cn("sticky top-0 z-20 hidden h-screen shrink-0 flex-col border-r border-hairline bg-sidebar/94 backdrop-blur-xl transition-[width] duration-300 lg:flex",collapsed?"w-[68px]":"w-[248px]")}> 
      <div className={cn("flex h-16 items-center border-b border-hairline px-4",collapsed&&"justify-center px-0")}><Link to="/app">{collapsed?<VetoMark/>:<Wordmark size="sm"/>}</Link></div>
      <SidebarBody collapsed={collapsed}/>
      <button onClick={()=>setCollapsed(c=>!c)} className="flex h-11 items-center justify-center gap-2 border-t border-hairline text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-foreground">{collapsed?<ChevronsRight className="size-4"/>:<><ChevronsLeft className="size-4"/>{locale==="ru"?"Свернуть":"Collapse"}</>}</button>
    </aside>
    <div className="relative z-10 flex min-w-0 flex-1 flex-col">
      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-hairline bg-background/78 px-3 backdrop-blur-2xl sm:px-5">
        <Sheet open={mobileNav} onOpenChange={setMobileNav}><SheetTrigger className="grid size-9 place-items-center rounded-xl border border-hairline lg:hidden"><Menu className="size-4"/></SheetTrigger><SheetContent side="left" className="w-72 bg-sidebar p-0"><SheetTitle className="sr-only">Navigation</SheetTitle><div className="flex h-16 items-center border-b border-hairline px-4"><Wordmark size="sm"/></div><SidebarBody collapsed={false} onNavigate={()=>setMobileNav(false)}/></SheetContent></Sheet>
        <Link to="/app" className="lg:hidden"><VetoMark/></Link>
        <button onClick={()=>setPaletteOpen(true)} className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-hairline bg-surface/70 px-3 text-left text-sm text-muted-foreground transition hover:border-primary/25 hover:bg-surface sm:max-w-xl"><Search className="size-4"/><span className="truncate">{t("search")}</span><kbd className="num ml-auto hidden rounded-md border border-hairline px-1.5 py-0.5 text-[9px] sm:block">⌘K</kbd></button>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={()=>setLocale(locale==="en"?"ru":"en")} className="hidden h-9 items-center gap-1.5 rounded-xl border border-hairline bg-surface/60 px-2.5 text-[10px] font-semibold tracking-[.12em] text-muted-foreground hover:text-foreground sm:flex"><Languages className="size-3.5"/>{locale.toUpperCase()}</button>
          <span className="hidden items-center gap-1.5 rounded-lg border border-pos/15 bg-pos/[.04] px-2.5 py-1.5 text-[10px] text-pos md:flex"><CircleDot className="size-3"/>{t("systemLive")}</span>
          <Link to="/alerts" className="relative grid size-9 place-items-center rounded-xl border border-hairline bg-surface/60 hover:bg-surface-2"><Bell className="size-4"/>{alerts.length>0&&<span className="num absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-primary text-[8px] font-bold text-primary-foreground">{alerts.length}</span>}</Link>
          <Link to="/ai" className="grid size-9 place-items-center rounded-xl border border-primary/20 bg-primary/[.07] text-primary"><Brain className="size-4"/></Link>
        </div>
      </header>
      <main className="min-w-0 flex-1 px-3 pb-24 pt-4 sm:px-5 lg:pb-8">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-hairline bg-background/96 backdrop-blur-xl lg:hidden">{MOBILE_TABS.map(tab=>{const active=pathname===tab.to||(tab.to!=="/app"&&pathname.startsWith(tab.to));return <Link key={tab.to} to={tab.to} className={cn("flex min-h-16 flex-col items-center justify-center gap-1 text-[9px] uppercase tracking-[.08em]",active?"text-primary":"text-muted-foreground")}><tab.icon className="size-5"/>{t(tab.key)}</Link>})}</nav>
    </div>
  </div>;
}
