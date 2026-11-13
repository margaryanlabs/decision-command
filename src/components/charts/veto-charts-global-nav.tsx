import { Link, useRouterState } from "@tanstack/react-router";
import { BookOpen, Bot, ChartCandlestick, CreditCard, Globe2, UserRound, Users } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { VetoAppearanceToggle } from "@/components/system/veto-appearance-toggle";
import "./veto-charts-global-nav.css";

/** The single product-wide navigation surface for the Charts consumer deployment.
 * Its links are real routes; no account, payment or market state is modified here.
 */
export function VetoChartsGlobalNav() {
  const { locale, setLocale } = useI18n();
  const ru = locale === "ru";
  const pathname = useRouterState({ select: s => s.location.pathname });
  const paperView = useRouterState({ select: s => new URLSearchParams(s.location.searchStr).get("paper") === "1" });
  const routes = [
    { to:"/veto-charts", name:ru?"Графики":"Charts", Icon:ChartCandlestick, active:pathname.startsWith("/veto-charts")&&!paperView },
    { to:"/eye-lite", name:"Eye Lite", Icon:Globe2, active:pathname.startsWith("/eye-lite") },
    { to:"/veto-charts?market=BTC&interval=15m&paper=1", name:"Paper Bot", Icon:Bot, active:pathname.startsWith("/veto-charts")&&paperView },
    { to:"/academy", name:ru?"Академия":"Academy", Icon:BookOpen, active:pathname.startsWith("/academy") },
    { to:"/community", name:ru?"Сообщество":"Community", Icon:Users, active:pathname.startsWith("/community") },
    { to:"/pricing", name:ru?"Тарифы":"Pricing", Icon:CreditCard, active:pathname.startsWith("/pricing")||pathname.startsWith("/billing") },
  ] as const;
  return <header className="vc-global-nav" data-vc-global-nav="true">
    <div className="vc-global-nav__inner">
      <Link to="/" className="vc-global-nav__brand" aria-label="VETO Charts — home">
        <img src="/veto-mark.svg" width={30} height={30} alt="" aria-hidden="true"/>
        <span><strong>VETO</strong><small>CHARTS</small></span>
      </Link>
      <nav className="vc-global-nav__links" aria-label={ru?"Главные разделы VETO Charts":"Main VETO Charts sections"}>
        {routes.map(({to,name,Icon,active}) =>
          <a key={to} href={to} className="vc-global-nav__link" aria-current={active?"page":undefined}>
            <Icon size={15} aria-hidden="true"/><span>{name}</span>
          </a>)}
      </nav>
      <div className="vc-global-nav__actions">
        <button type="button" className="vc-global-nav__locale" aria-label={ru?"Switch to English":"Переключить на русский"}
          onClick={()=>setLocale(ru?"en":"ru")}>{ru?"RU":"EN"}</button>
        <VetoAppearanceToggle/>
        <Link to="/account" className="vc-global-nav__account" aria-label={ru?"Личный кабинет":"My account"}>
          <UserRound size={16} aria-hidden="true"/><span>{ru?"Кабинет":"Account"}</span>
        </Link>
      </div>
    </div>
  </header>;
}
