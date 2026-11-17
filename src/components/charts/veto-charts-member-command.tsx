/**
 * VETO Charts / authenticated member command surface.
 * Uses existing member props and local saved-chart metadata only.
 * Paper and billing truth stay in their separate owner-checked server widgets.
 * Never infer an active exchange, P&L or a paid billing entitlement.
 */
import {Link} from "@tanstack/react-router";
import {
  ArrowRight,BookOpen,Bot,ChartCandlestick,Clock3,
  LockKeyhole,Radar,ShieldCheck,Wallet,
} from "lucide-react";
import {chartLinkForSavedMarket,chartLinkForSavedWatch} from "@/domain/veto-charts-v74-market-links";
import "./veto-charts-member-command.css";

type Section="bots"|"journal"|"quant"|"exchange"|"membership"|"watch"|"profile"|"watchlist";
type Props={
  ru:boolean;
  email:string|null;
  plan:string;
  lastSymbol:string|null;
  lastInterval:string|null;
  favoriteCount:number;
  onSection:(section:Section)=>void;
};
export function VetoChartsMemberCommand({
  ru,email,plan,lastSymbol,lastInterval,favoriteCount,onSection,
}:Props){
  // Do not advertise a last timeframe unless the validated URL preserves it.
  const marketHref=lastSymbol?chartLinkForSavedMarket(lastSymbol):null;
  const exactHref=lastSymbol&&lastInterval?chartLinkForSavedWatch(lastSymbol,lastInterval):null;
  const chartHref=exactHref??marketHref??"/veto-charts";
  const resume=marketHref&&lastSymbol
    ?(exactHref&&lastInterval?lastSymbol+" · "+lastInterval.toUpperCase():lastSymbol)
    :null;
  const actions=[
    {id:"bots",label:ru?"Мои Paper Bots":"My Paper Bots",
      note:ru?"Статус, риск и серверные решения":"Status, risk and server decisions",Icon:Bot},
    {id:"journal",label:ru?"Торговый дневник":"Trading journal",
      note:ru?"Виртуальные исполнения и результаты":"Virtual fills and outcomes",Icon:BookOpen},
    {id:"exchange",label:ru?"Подключения бирж":"Exchange connections",
      note:ru?"Проверить доступ и ограничения":"Inspect access and restrictions",Icon:Wallet},
    {id:"watch",label:ru?"Центр наблюдений":"Watch center",
      note:ru?"Условия, рынки и уведомления":"Conditions, markets and alerts",Icon:Radar},
  ] as const;
  return <section className="vc-final-member" data-veto-member-command
    aria-label={ru?"Личный штаб VETO Charts":"VETO Charts member command center"}>
    <header className="vc-final-member__header">
      <div className="vc-final-member__intro">
        <span className="vc-final-member__eyebrow">VETO CHARTS / ACCOUNT</span>
        <h2>{ru?"Мой рабочий штаб":"My command center"}</h2>
        <p>{ru?"Личный доступ, Paper Bot, журнал и источники данных в одном месте.":
          "Your access, Paper Bot, journal and data sources in one place."}</p>
      </div>
      <div className="vc-final-member__access">
        <span><ShieldCheck size={15} aria-hidden="true"/>
          {ru?"Сессия аккаунта":"Account session"}</span>
        <strong>{email??(ru?"Email не указан":"Email unavailable")}</strong>
        <button type="button" onClick={()=>onSection("profile")}>
          {ru?"Настройки аккаунта":"Account settings"} <ArrowRight size={15} aria-hidden="true"/>
        </button>
      </div>
    </header>
    <div className="vc-final-member__metrics" aria-label={ru?"Сведения кабинета":"Account overview"}>
      <button type="button" onClick={()=>onSection("membership")}>
        <small>{ru?"ДОСТУП ПО ПРОФИЛЮ":"PROFILE ACCESS"}</small>
        <strong>{plan}</strong>
        <span>{ru?"Проверить срок и платежи":"Review period and payments"} <ArrowRight size={14}/></span>
      </button>
      <button type="button" onClick={()=>onSection("bots")}>
        <small>{ru?"PAPER · ВИРТУАЛЬНО":"PAPER · VIRTUAL"}</small>
        <strong>{ru?"Серверный журнал":"Server ledger"}</strong>
        <span>{ru?"Фактическое состояние ниже":"Verified state below"} <ArrowRight size={14}/></span>
      </button>
      <button type="button" onClick={()=>onSection("watchlist")}>
        <small>{ru?"МОИ РЫНКИ":"SAVED MARKETS"}</small>
        <strong>{favoriteCount}</strong>
        <span>{ru?"Сохранено на устройстве":"Saved on this device"} <ArrowRight size={14}/></span>
      </button>
      <button type="button" onClick={()=>onSection("exchange")}>
        <small>{ru?"БИРЖИ · ДОСТУП":"EXCHANGE ACCESS"}</small>
        <strong>{ru?"Проверить статус":"Check status"}</strong>
        <span>{ru?"Не выдаём доступ за подключение":"No implied connection"} <ArrowRight size={14}/></span>
      </button>
    </div>
    <div className="vc-final-member__resume">
      <div><span><Clock3 size={15}/>{ru?"ПРОДОЛЖИТЬ ИССЛЕДОВАНИЕ":"CONTINUE RESEARCH"}</span>
        <strong>{resume??(ru?"Выберите рынок в терминале":"Choose a market in the terminal")}</strong>
        <small>{ru?"Последний график — локальное сохранение, не торговый сигнал.":
          "Last chart is saved locally; not a trading signal."}</small>
      </div>
      <Link to={chartHref}>{ru?"Открыть график":"Open chart"}<ChartCandlestick size={18}/></Link>
    </div>
    <div className="vc-final-member__actions">
      <div className="vc-final-member__section-head">
        <strong>{ru?"Быстрые действия":"Quick actions"}</strong>
        <span>{ru?"Никаких реальных ордеров":"No live orders"}</span>
      </div>
      <div className="vc-final-member__actions-grid">
        {actions.map(({id,label,note,Icon})=>
          <button type="button" key={id} onClick={()=>onSection(id)}>
            <Icon size={21} aria-hidden="true"/>
            <strong>{label}</strong>
            <small>{note}</small>
            <ArrowRight size={16} className="vc-final-member__arrow" aria-hidden="true"/>
          </button>)}
      </div>
    </div>
    <div className="vc-final-member__boundary"><LockKeyhole size={17} aria-hidden="true"/>
      <span>{ru?"Реальная торговля закрыта. Баланс Paper и результаты показываются только по серверному журналу ниже.":
        "Live trading is disabled. Paper equity and outcomes are shown only from the server ledger below."}</span>
    </div>
  </section>;
}
