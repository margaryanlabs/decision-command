import { Activity, Database, RadioTower, ShieldAlert, ShieldCheck } from "lucide-react";
import type { VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import { commandSourceQuote } from "@/domain/command-live-projection";
import "./veto-source-pulse.css";

type LiveFeedStatus = "MISSING_ENV" | "CONNECTING" | "LIVE" | "EMPTY" | "STALE" | "DEGRADED" | "OFFLINE" | string;

function badgeStatus(value: LiveFeedStatus): "good" | "slow" | "off" {
  return value === "LIVE" ? "good" : value === "CONNECTING" || value === "STALE" ? "slow" : "off";
}
function localized(ru: boolean, ruText: string, enText: string) { return ru ? ruText : enText; }
function sourceStatusText(value: LiveFeedStatus, ru: boolean) {
  const labels: Record<string, [string,string]> = {
    LIVE:["РАБОТАЕТ","AVAILABLE"],
    CONNECTING:["ПОДКЛЮЧЕНИЕ","CONNECTING"],
    STALE:["УСТАРЕЛО","STALE"],
    OFFLINE:["OFFLINE","OFFLINE"],
    DEGRADED:["СБОЙ","DEGRADED"],
    EMPTY:["НЕТ ПУБЛИКАЦИЙ","NO PUBLICATIONS"],
    MISSING_ENV:["НЕ НАСТРОЕНО","NOT CONFIGURED"],
  };
  return (labels[value] ?? [value,value])[ru?0:1];
}
/**
 * These are independent *observed transport states*, not a synthetic market
 * "health score". Admission and safety LIVE mean at least one trusted
 * publication; neither is a promise about every listed cryptocurrency.
 */
export function VetoSourcePulse({ snapshots, now, marketConnection, admissionStatus, safetyStatus, ru }: {
  snapshots: readonly VetoLiveSnapshot[];
  now: number;
  marketConnection: string;
  admissionStatus: LiveFeedStatus;
  safetyStatus: LiveFeedStatus;
  ru: boolean;
}) {
  const quotes=snapshots.filter(snapshot=>commandSourceQuote(snapshot,now).state==="LIVE").length;
  const marketStatus: LiveFeedStatus=quotes>0?"LIVE":marketConnection==="CONNECTING"?"CONNECTING":
    marketConnection==="DEGRADED"?"DEGRADED":marketConnection==="OFFLINE"?"OFFLINE":"STALE";
  const services=[
    {key:"quotes",name:localized(ru,"Цены","Quotes"),note: "HYPERLIQUID",status:marketStatus,
      detail: quotes + " / " + snapshots.length, icon:RadioTower},
    {key:"admission",name:localized(ru,"Рекомендации","Decisions"),note:"TRADE ADMISSION",
      status:admissionStatus,detail:sourceStatusText(admissionStatus,ru),icon:Activity},
    {key:"safety",name:localized(ru,"Риск-контроль","Risk Gate"),note:"MARKET SAFETY",
      status:safetyStatus,detail:sourceStatusText(safetyStatus,ru),icon:ShieldCheck},
  ];
  const all=marketStatus==="LIVE" && admissionStatus==="LIVE" && safetyStatus==="LIVE";
  return <section className="vc-source-pulse" aria-label={localized(ru,"Состояние оригинальных источников VETO","VETO original source health")}>
    <div className="vc-source-pulse__title"><div><span className="vc-live-kicker"><Database size={14}/> SYSTEM / OBSERVABILITY</span>
      <h3>{localized(ru,"Что реально работает","What's actually connected")}</h3></div>
      <span className={"vc-source-pulse__aggregate "+(all?"good":"slow")}>
        {all?<ShieldCheck size={14}/>:<ShieldAlert size={14}/>}
        {all?localized(ru,"ПУБЛИКАЦИИ ЕСТЬ","SOURCES PUBLISHING"):localized(ru,"ЧАСТИЧНО / НЕТ ДАННЫХ","PARTIAL / NO DATA")}
      </span>
    </div>
    <div className="vc-source-pulse__grid">
      {services.map(item=><div className="vc-source-pulse__item" key={item.key}>
        <span className="vc-source-pulse__icon"><item.icon size={16}/></span>
        <div><b>{item.name}</b><small>{item.note}</small></div>
        <span className={"vc-source-pulse__status "+badgeStatus(item.status)}>{item.detail}</span>
      </div>)}
    </div>
    <p>{localized(ru,
      "Статусы независимы. Свежие котировки не означают, что торговый вход разрешён. Источники с ошибками не заменяются демонстрационными данными.",
      "Each source has its own status. Live quotes do not authorize a trade. Failed feeds are never replaced with demonstration data.")}</p>
  </section>;
}
