import { Activity, ArrowRight, DatabaseZap, RadioTower, ShieldCheck } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import type { MarketConnectionState } from "@/data/market/types";
import { useI18n } from "@/lib/i18n";

/** Transport visibility only. No decisions, authority or derived trading scores. */
export function MarketEvidenceTransport({
  snapshot, transport, runtime, safety, admission,
}:{
  snapshot: VetoLiveSnapshot;
  transport: MarketConnectionState;
  runtime: string;
  safety: string;
  admission: string;
}) {
  const { locale }=useI18n();
  const ru=locale==="ru";
  const marketLabel=transport==="LIVE"?"WEBSOCKET LIVE"
    :transport==="POLLING"?(ru?"REST / ПРОВЕРЕННЫЕ СНИМКИ":"REST / VERIFIED SNAPSHOTS")
    :transport;
  const states=[
    {label:ru?"РЫНОЧНЫЙ ИСТОЧНИК":"MARKET QUOTE",state:marketLabel,desc:transport==="POLLING"
      ?ru?"Реальные REST-котировки; WebSocket недоступен или ожидает наблюдений.":"Real REST quotes; WebSocket unavailable or not yet observed."
      :ru?"Hyperliquid, независимая рыночная цена.":"Hyperliquid independent public market quote.",Icon:RadioTower,ok:transport==="LIVE"||transport==="POLLING"},
    {label:ru?"ОСНОВНОЙ ДВИЖОК":"CANONICAL WORKER",state:runtime,desc:ru?"Heartbeat и расчёт моделей VETO — отдельный контур.":"VETO heartbeat and models run separately from the browser feed.",Icon:Activity,ok:runtime==="LIVE"},
    {label:"SAFETY / ADMISSION",state:safety+" / "+admission,desc:ru?"Решение допускается к показу только после всех проверок свежести.":"A decision is shown only after all independent freshness gates pass.",Icon:ShieldCheck,ok:safety==="LIVE"&&admission==="LIVE"},
  ];
  return <section className="my-4 min-w-0 overflow-hidden rounded-2xl border border-white/[.09] bg-[#0b0e12] p-4 sm:p-5" aria-label={ru?"Диагностика источников рынка":"Market source diagnostics"}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-[10px] font-extrabold tracking-[.12em] text-[#ff9783]"><DatabaseZap size={15}/> VETO / EVIDENCE TRANSPORT</div>
      <span className="text-[10px] text-white/50">{snapshot.symbol} · {snapshot.isLive&&snapshot.evidencePhase==="LIVE"?(ru?"ПОДТВЕРЖДЁННОЕ РЕШЕНИЕ":"VERIFIED DECISION"):(ru?"РЕШЕНИЕ ОЖИДАЕТ ИСТОЧНИКИ":"DECISION AWAITING SOURCES")}</span>
    </div>
    <div className="mt-4 grid gap-2 lg:grid-cols-3">
      {states.map(item=><div key={item.label} className="min-w-0 rounded-xl border border-white/[.075] bg-white/[.018] p-4">
        <div className="flex items-center gap-2 text-[10px] font-extrabold tracking-[.1em] text-white/55"><item.Icon size={14}/>{item.label}</div>
        <strong className={"mt-3 block break-words text-sm font-semibold "+(item.ok?"text-[#a6debd]":"text-[#eeb18e]")}>{item.state}</strong>
        <p className="mt-2 text-[11px] leading-5 text-white/55">{item.desc}</p>
      </div>)}
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[.075] pt-3">
      <p className="text-[11px] leading-5 text-white/55">{ru
        ?"REST-котировка может восстановить read-only контекст, но не даёт разрешения на реальные сделки. Недоступные данные никогда не превращаются в BUY/SELL."
        :"A REST quote can restore read-only market context, but never grants live-order authority. Missing data cannot become BUY/SELL."}</p>
      <Link to="/runtime" className="inline-flex min-h-9 shrink-0 items-center gap-1 text-xs font-semibold text-[#ffa18f]">{ru?"Диагностика системы":"System diagnostics"}<ArrowRight size={14}/></Link>
    </div>
  </section>;
}
