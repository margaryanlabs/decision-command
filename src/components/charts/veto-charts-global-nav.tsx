import {VetoInstall} from "./veto-install";
import { useEffect, useRef } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, LayoutGrid, LifeBuoy, UserRound, X } from "lucide-react";
import { chartsWorkspaceDestination, RENAISSANCE_WORKSPACES as routes } from "@/domain/veto-charts-workspaces";
import { useI18n } from "@/lib/i18n";
import { VetoAppearanceToggle, setVetoAppearancePreference } from "@/components/system/veto-appearance-toggle";
import { VetoLanguageSwitcher } from "@/components/charts/veto-language-switcher";
import "./veto-charts-global-nav.css";
import "./veto-platform.css";
import "./veto-responsive-global.css";
import "./veto-precision.css";

export function VetoChartsGlobalNav() {
  const { locale, t } = useI18n();
  const ru = locale === "ru";
  const hrefFor = (path: string) => locale === "en" ? path : `${path}${path.includes("?")?"&":"?"}lang=${encodeURIComponent(locale)}`;
  const router = useRouter();
  const pathname = useRouterState({ select: state => state.location.pathname });
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const genesisHome = pathname === "/" && (locale === "en" || ru);
  const primary = [
    [routes.today, ru ? "Сегодня":"Today", ru ? "Сегодня":"Today"],
    [routes.terminal, "VETO Terminal", ru ? "Терминал":"Terminal"],
    [routes.ai, "VETO AI", "AI"],
    [routes.atlas,"ATLAS","ATLAS"],
    [routes.helix,"HELIX Private","HELIX"],
  ] as const;
  const groups = [
    [ru?"Рабочие пространства":"Workspaces", primary],
    [ru?"Исследования":"Research",[
      ["/markets",ru?"Поиск рынков":"Search markets"],
      ["/veto-ai?library=1",ru?"Библиотека":"Library"],
      ["/account?view=watch",ru?"Уведомления":"Notifications"],
    ]],
    [ru?"Аккаунт и помощь":"Account & help",[
      ["/account?view=profile",ru?"Настройки":"Settings"],
      ["/pricing",t("chartNavPricing")],
      ["/support",t("chartNavHelp")],
    ]],
  ] as const;
  const destination = chartsWorkspaceDestination(pathname);
  const accountActive = ["/account", "/login", "/signup", "/register"].includes(pathname.replace(/\/$/, ""));
  const activations = accountActive ? "/account" : destination;
  const activeRoute = groups.flatMap(([, items]) => [...items])
    .find(([to]) => activations === to || activations.startsWith(to + "/"));
  const menuTitle = genesisHome ? (ru ? "Продукты" : "Products") : (ru ? "Рабочие пространства" : "Workspaces");

  function openMenu() {
    if (!dialog.current || dialog.current.open) return;
    router.history.push(router.history.location.href, { vetoPlatformMenu: true });
    dialog.current.showModal();
    trigger.current?.setAttribute("aria-expanded", "true");
  }

  function closeMenu(goBack = true) {
    dialog.current?.close();
    trigger.current?.setAttribute("aria-expanded", "false");
    trigger.current?.focus();
    if (goBack && window.history.state?.vetoPlatformMenu === true) router.history.back();
  }

  function openDestination(event: React.MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    // Replace the drawer's history entry so Back returns to the previous page.
    if (href === router.history.location.href) closeMenu();
    else {
      closeMenu(false);
      router.history.replace(href);
    }
  }

  useEffect(() => {
    function handleBack() {
      if (!dialog.current?.open) return;
      dialog.current.close();
      trigger.current?.setAttribute("aria-expanded", "false");
      trigger.current?.focus();
    }
    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, []);

  return <header className="vc-global-nav vi-nav" data-vc-global-nav="true" data-workspace={destination}>
    <div className="vc-global-nav__inner">
      <a href={hrefFor("/")} className="vc-global-nav__brand" aria-label="VETO Intelligence">
        <img src="/veto-mark.svg" width={32} height={32} alt=""/>
        <span><strong>VETO</strong><small>INTELLIGENCE</small></span>
      </a>
      <span className="vi-nav-context">{activeRoute?.[1]}</span>
      <nav className="vc-global-nav__links" aria-label={ru ? "Основная навигация" : "Primary navigation"}>
        {primary.map(([to, name, shortName]) =>
          <a key={to} href={hrefFor(to)} onClick={e=>{if(!e.button&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();router.history.push(hrefFor(to))}}} className="vc-global-nav__link" aria-label={name}
            aria-current={activations === to ? "page" : undefined}>{shortName}</a>)}
      </nav>
      <div className="vc-global-nav__actions">
        <VetoLanguageSwitcher mode="compact" />
        <VetoAppearanceToggle/>
        <a href={hrefFor("/support")} className="vc-global-nav__help" aria-label={t("chartNavHelp")}
          aria-current={activations === "/support" ? "page" : undefined}><LifeBuoy size={18}/></a>
        <button type="button" ref={trigger} className="vi-nav-menu" aria-haspopup="dialog"
          aria-controls="veto-platform-menu" aria-expanded="false" aria-label={menuTitle} onClick={openMenu}>
          <span>{menuTitle} <ChevronDown size={14} aria-hidden="true"/></span><LayoutGrid size={20} aria-hidden="true"/>
        </button>
        <a href={hrefFor("/account")} className="vc-global-nav__account" aria-current={accountActive ? "page" : undefined}
          aria-label={t("chartNavMyAccount")}>
          <UserRound size={18}/><span>{t("chartNavAccount")}</span>
        </a>
      </div>
    </div>
    <dialog id="veto-platform-menu" className="vi-nav-dialog" ref={dialog} aria-labelledby="veto-platform-menu-title"
      onCancel={event => { event.preventDefault(); closeMenu(); }}
      onClick={event => { if (event.target === event.currentTarget) closeMenu(); }}>
      <div className="vi-nav-sheet">
        <div className="vi-nav-sheet-heading">
          <h2 id="veto-platform-menu-title">{menuTitle}</h2>
          <button type="button" className="vi-nav-menu vi-nav-menu-close" onClick={() => closeMenu()} aria-label={t("chartNavClose")} autoFocus><X size={20}/></button>
        </div>
        <nav aria-label={menuTitle} className="vi-nav-products">
          {groups.map(([label, items], index) => (
            <section key={label} aria-labelledby={`veto-workspaces-group-${index}`}>
              <h3 id={`veto-workspaces-group-${index}`}>{label}</h3>
              <ul>
                {items.map(([to, name]) => {
                  const href = hrefFor(to);
                  return <li key={to}>
                    <a href={href} aria-current={activeRoute?.[0] === to ? "page" : undefined}
                      onClick={event => openDestination(event, href)}>
                      {name}<ChevronRight size={16} aria-hidden="true"/>
                    </a>
                  </li>;
                })}
              </ul>
            </section>
          ))}
        </nav>
        {genesisHome && <nav className="vi-nav-genesis-sections" aria-label={ru ? "Разделы главной страницы" : "Explore the landing"}>
          {([
            ["capabilities", "Charts / CoPilot"],
            ["veto-research", ru ? "Мировые исследования" : "Global research"],
            ["veto-living", "Living Intelligence"],
            ["veto-mobile-showcase", ru ? "Мобильный доступ" : "Mobile access"],
            ["veto-technology", "CORE / LABS"],
            ["veto-pricing", ru ? "Подписки" : "Membership"],
          ] as const).map(([id, label]) => <a key={id} href={hrefFor("/") + "#" + id}
            onClick={event => {
              if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              // Preserve the selected case and locale when jumping within the same document.
              const url = new URL(window.location.href);
              url.hash = id;
              closeMenu(false);
              router.history.replace(url.pathname + url.search + url.hash);
              window.requestAnimationFrame(() => document.getElementById(id!)?.scrollIntoView({ block: "start" }));
            }}>{label}<ChevronRight size={14} aria-hidden="true"/></a>)}
        </nav>}
        <VetoInstall ru={ru}/>
        <div className="vi-nav-preferences">
          <VetoLanguageSwitcher mode="full" />
          <VetoAppearanceToggle/>
          <button type="button" className="vi-nav-menu" onClick={()=>setVetoAppearancePreference("system")}>{ru?"Как в системе":"System theme"}</button>
        </div>
      </div>
    </dialog>
  </header>;
}
