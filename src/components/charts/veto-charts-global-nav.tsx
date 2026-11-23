import { useEffect, useRef } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { ArrowUpRight, ChevronDown, LifeBuoy, Menu, UserRound, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoAppearanceToggle } from "@/components/system/veto-appearance-toggle";
import { VetoLanguageSwitcher } from "@/components/charts/veto-language-switcher";
import "./veto-charts-global-nav.css";
import "./veto-platform.css";
import "./veto-responsive-global.css";

export function VetoChartsGlobalNav() {
  const { locale, t } = useI18n();
  const hrefFor = (href: string) => localizedPublicHref(href, locale);
  const router = useRouter();
  const pathname = useRouterState({ select: state => state.location.pathname });
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const labels = [
    ["/veto-charts", "VETO Charts", t("chartNavCharts")],
    ["/charts-bots", "VETO Bots", t("chartNavBots")],
    ["/eye-lite", "VETO EYE", "VETO EYE"],
    ["/helix-private", "HELIX Private", "HELIX"],
    ["/academy", t("chartNavAcademy"), t("chartNavAcademy")],
    ["/community", t("chartNavCommunity"), t("chartNavCommunity")],
    ["/support", t("chartNavHelp"), t("chartNavHelp")],
    ["/pricing", t("chartNavPricing"), t("chartNavPricing")],
  ] as const;
  const activeRoute = labels.find(([to]) => pathname === to || pathname.startsWith(to + "/"));
  const activations = pathname === "/faq" ? "/support" : pathname === "/billing" || pathname.startsWith("/billing/") ? "/pricing" : activeRoute?.[0];
  const accountActive = ["/account", "/login", "/signup", "/register"].includes(pathname.replace(/\/$/, ""));
  const menuTitle = t("chartNavSections");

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
      <span className="vi-nav-context">{activeRoute?.[1] ?? (accountActive ? t("chartNavAccount") : "")}</span>
      <nav className="vc-global-nav__links" aria-label={menuTitle}>
        {labels.slice(0, 5).map(([to, name, shortName]) =>
          <a key={to} href={hrefFor(to)} className="vc-global-nav__link" aria-label={name}
            aria-current={activations === to ? "page" : undefined}>{shortName}</a>)}
      </nav>
      <div className="vc-global-nav__actions">
        <VetoLanguageSwitcher mode="compact" />
        <Link to="/support" className="vc-global-nav__help" aria-label={t("chartNavHelp")}
          aria-current={activations === "/support" ? "page" : undefined}><LifeBuoy size={18}/></Link>
        <button type="button" ref={trigger} className="vi-nav-menu" aria-haspopup="dialog"
          aria-controls="veto-platform-menu" aria-expanded="false" aria-label={menuTitle} onClick={openMenu}>
          <span>{t("chartNavMore")} <ChevronDown size={14}/></span><Menu size={20} />
        </button>
        <Link to="/account" className="vc-global-nav__account" aria-current={accountActive ? "page" : undefined}
          aria-label={t("chartNavMyAccount")}>
          <UserRound size={18}/><span>{t("chartNavAccount")}</span>
        </Link>
      </div>
    </div>
    <dialog id="veto-platform-menu" className="vi-nav-dialog" ref={dialog} aria-labelledby="veto-platform-menu-title"
      onCancel={event => { event.preventDefault(); closeMenu(); }}
      onClick={event => { if (event.target === event.currentTarget) closeMenu(); }}>
      <div className="vi-nav-sheet">
        <div className="vi-nav-sheet-heading">
          <h2 id="veto-platform-menu-title">{menuTitle}</h2>
          <button type="button" className="vi-nav-menu vi-nav-menu-close" onClick={() => closeMenu()} aria-label={t("chartNavClose")}><X size={20}/></button>
        </div>
        <nav aria-label={menuTitle}>
          {labels.map(([to, name]) => <a key={to} href={hrefFor(to)}
            aria-current={activations === to ? "page" : undefined} onClick={event => openDestination(event, hrefFor(to))}>
            {name}<ArrowUpRight size={16} aria-hidden="true"/>
          </a>)}
        </nav>
        <div className="vi-nav-preferences">
          <VetoLanguageSwitcher mode="full" />
          <VetoAppearanceToggle/>
        </div>
      </div>
    </dialog>
  </header>;
}
