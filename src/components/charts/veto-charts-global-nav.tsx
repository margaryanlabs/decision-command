import { useEffect, useRef } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { ArrowUpRight, ChevronDown, LifeBuoy, Menu, UserRound, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoAppearanceToggle } from "@/components/system/veto-appearance-toggle";
import "./veto-charts-global-nav.css";
import "./veto-platform.css";

export function VetoChartsGlobalNav() {
  const { locale, setLocale } = useI18n();
  const ru = locale === "ru";
  const hrefFor = (href: string) => localizedPublicHref(href, ru ? "ru" : "en");
  const router = useRouter();
  const pathname = useRouterState({ select: state => state.location.pathname });
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const labels = [
    ["/veto-charts", "VETO Charts", ru ? "Графики" : "Charts"],
    ["/charts-bots", "VETO Bots", ru ? "Боты" : "Bots"],
    ["/eye-lite", "Eye Lite", "Eye Lite"],
    ["/helix-private", "HELIX Private", "HELIX"],
    ["/academy", ru ? "Академия" : "Academy", ru ? "Академия" : "Academy"],
    ["/community", ru ? "Сообщество" : "Community", ru ? "Сообщество" : "Community"],
    ["/support", ru ? "Помощь" : "Help", ru ? "Помощь" : "Help"],
    ["/pricing", ru ? "Тарифы" : "Pricing", ru ? "Тарифы" : "Pricing"],
  ] as const;
  const activeRoute = labels.find(([to]) => pathname === to || pathname.startsWith(to + "/"));
  const activations = pathname === "/faq" ? "/support" : pathname === "/billing" || pathname.startsWith("/billing/") ? "/pricing" : activeRoute?.[0];
  const accountActive = ["/account", "/login", "/signup", "/register"].includes(pathname.replace(/\/$/, ""));
  const menuTitle = ru ? "Разделы платформы" : "Platform navigation";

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

  return <header className="vc-global-nav vi-nav" data-vc-global-nav="true">
    <div className="vc-global-nav__inner">
      <Link to="/" className="vc-global-nav__brand" aria-label="VETO Intelligence">
        <img src="/veto-mark.svg" width={32} height={32} alt=""/>
        <span><strong>VETO</strong><small>INTELLIGENCE</small></span>
      </Link>
      <span className="vi-nav-context">{activeRoute?.[1] ?? (accountActive ? (ru ? "Кабинет" : "Account") : "")}</span>
      <nav className="vc-global-nav__links" aria-label={menuTitle}>
        {labels.slice(0, 5).map(([to, name, shortName]) =>
          <a key={to} href={hrefFor(to)} className="vc-global-nav__link" aria-label={name}
            aria-current={activations === to ? "page" : undefined}>{shortName}</a>)}
      </nav>
      <div className="vc-global-nav__actions">
        <Link to="/support" className="vc-global-nav__help" aria-label={ru ? "Помощь VETO" : "VETO help"}
          aria-current={activations === "/support" ? "page" : undefined}><LifeBuoy size={18}/></Link>
        <button type="button" ref={trigger} className="vi-nav-menu" aria-haspopup="dialog"
          aria-controls="veto-platform-menu" aria-expanded="false" aria-label={menuTitle} onClick={openMenu}>
          <span>{ru ? "Ещё" : "More"} <ChevronDown size={14}/></span><Menu size={20} />
        </button>
        <Link to="/account" className="vc-global-nav__account" aria-current={accountActive ? "page" : undefined}
          aria-label={ru ? "Личный кабинет" : "My account"}>
          <UserRound size={18}/><span>{ru ? "Кабинет" : "Account"}</span>
        </Link>
      </div>
    </div>
    <dialog id="veto-platform-menu" className="vi-nav-dialog" ref={dialog} aria-labelledby="veto-platform-menu-title"
      onCancel={event => { event.preventDefault(); closeMenu(); }}
      onClick={event => { if (event.target === event.currentTarget) closeMenu(); }}>
      <div className="vi-nav-sheet">
        <div className="vi-nav-sheet-heading">
          <h2 id="veto-platform-menu-title">{menuTitle}</h2>
          <button type="button" className="vi-nav-menu vi-nav-menu-close" onClick={() => closeMenu()} aria-label={ru ? "Закрыть" : "Close"}><X size={20}/></button>
        </div>
        <nav aria-label={menuTitle}>
          {labels.map(([to, name]) => <a key={to} href={hrefFor(to)}
            aria-current={activations === to ? "page" : undefined} onClick={event => openDestination(event, hrefFor(to))}>
            {name}<ArrowUpRight size={16} aria-hidden="true"/>
          </a>)}
        </nav>
        <div className="vi-nav-preferences">
          <button type="button" aria-label={ru ? "Switch to English" : "Переключить на русский"}
            onClick={() => {
              closeMenu(false);
              setLocale(ru ? "en" : "ru");
            }}>{ru ? "EN · English" : "RU · Русский"}</button>
          <VetoAppearanceToggle/>
        </div>
      </div>
    </dialog>
  </header>;
}
