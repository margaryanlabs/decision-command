import { useState } from "react";
import { Activity, ArrowRight, ChevronDown, Clock3, Crosshair, Info, Layers3, RadioTower, ShieldAlert, ShieldCheck, Target } from "lucide-react";
import { classifyOpportunity } from "@/domain/live-opportunity-radar";
import type { VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import type { CommandResearchPlan, CommandResearchLevel } from "@/domain/command-candle-research";
import { getCommandCandleResearch } from "./command-candle.functions";
import "./veto-candle-plan.css";

const txt=(ru:boolean,a:string,b:string)=>ru?a:b;
const fmt=(value:number)=>{
  const places=value>=1000?2:value>=1?4:7;
  return new Intl.NumberFormat("en-US",{maximumFractionDigits:places}).format(value);
};
type Load = {symbol:string; status:"PENDING"|"DONE"|"ERROR"; plan:CommandResearchPlan|null};
function Candidate({level,ru}: {level:CommandResearchLevel;ru:boolean}) {
  return <div className="vc-candleplan__candidate">
    <div className="vc-candleplan__levels">
      <div><span>{txt(ru,"Закрытие свечи / ориентир входа","Last candle close / entry reference")}</span><strong>{fmt(level.entry)}</strong></div>
      <div><span>STOP / {txt(ru,"исторический диапазон","historical swing")}</span><strong>{fmt(level.stop)}</strong></div>
      <div><span>TAKE PROFIT 1 · 1.5R</span><strong>{fmt(level.takeProfit1)}</strong></div>
      <div><span>TAKE PROFIT 2 · 2.5R</span><strong>{fmt(level.takeProfit2)}</strong></div>
    </div>
    <div className="vc-candleplan__measurement">
      <div><span>{txt(ru,"Дистанция до стопа","Stop distance")}</span><b>{level.riskDistancePct.toFixed(2)}%</b></div>
      <div><span>ATR / 14</span><b>{fmt(level.atr14)}</b></div>
      <div><span>{txt(ru,"Swing / 20 свечей","Swing / 20 bars")}</span><b>{fmt(level.observedSwing)}</b></div>
    </div>
  </div>;
}
export function VetoCandleResearch({snapshot,now,ru}: {
  snapshot:VetoLiveSnapshot;now:number;ru:boolean;
}) {
  const [open,setOpen]=useState(false);
  const [load,setLoad]=useState<Load|null>(null);
  const approved=classifyOpportunity(snapshot,now)==="ENTRY";
  const direction=snapshot.state==="ENTER_LONG"?"LONG":snapshot.state==="ENTER_SHORT"?"SHORT":null;
  const result=load?.symbol===snapshot.symbol?load:null;
  const plan=result?.status==="DONE" && result.plan && result.plan.expiresAt>now ? result.plan : null;
  const canPresent=Boolean(approved && direction && plan && plan.symbol===snapshot.symbol);
  const selected=canPresent ? (direction==="LONG"?plan?.long:plan?.short) : null;
  const request=async()=>{
    if(result?.status==="PENDING")return;
    const symbol=snapshot.symbol;
    setLoad({symbol,status:"PENDING",plan:null});
    try {
      const computed=await getCommandCandleResearch({data:{symbol}});
      setLoad({symbol,status:"DONE",plan:computed});
    } catch {
      setLoad({symbol,status:"ERROR",plan:null});
    }
  };
  return <section className="vc-candleplan" aria-label={txt(ru,"Серверный анализ структуры свечей","Server candle structure research")}>
    <button type="button" className="vc-candleplan__heading" onClick={()=>setOpen(p=>!p)} aria-expanded={open}>
      <span className="vc-candleplan__icon"><Crosshair size={23}/></span>
      <span className="vc-candleplan__title"><small>VETO / STRUCTURE RESEARCH</small>
        <b>{txt(ru,"Зоны входа, стопа и целей","Entry · Stop · Target research")}</b>
        <em>{txt(ru,"Расчёт на сервере из реальных закрытых свечей","Server-derived from verified closed candles")}</em></span>
      <ChevronDown size={18} className={open?"open":""}/>
    </button>
    {open ? <div className="vc-candleplan__body">
      <div className="vc-candleplan__notice"><Info size={16}/><span>
        {txt(ru,"Это исследовательская модель: последние 48 закрытых свечей, swing 20 и ATR 14. Цели 1.5R и 2.5R — заданные коэффициенты, не прогноз. Сделки запрещены.",
          "Research model: last 48 closed bars, 20-bar swing and ATR14. Targets 1.5R and 2.5R are chosen multiples, not forecasts. No orders.")}</span>
      </div>
      <div className="vc-candleplan__gate" data-active={approved}>
        {approved?<ShieldCheck size={18}/>:<ShieldAlert size={18}/>}
        <span>{approved ? txt(ru,
          "Есть актуальный направленный допуск оригинального VETO. Это не автоматическое одобрение рассчитанных уровней.",
          "A current original VETO directional admission exists. It does not approve these calculated levels.")
          :txt(ru,
          "У оригинального Decision Engine нет актуального направленного допуска. Исследовательские уровни не публикуются как рекомендация.",
          "Original Decision Engine has no current directional admission. Research levels are not presented as a recommendation.")}</span>
      </div>
      <button type="button" className="vc-candleplan__run" disabled={result?.status==="PENDING"} onClick={()=>void request()}>
        <RadioTower size={16}/>{result?.status==="PENDING"
          ?txt(ru,"Получаем проверенные свечи…","Fetching verified closed candles…")
          :txt(ru,"Проверить структуру на сервере","Check structure on server")}<ArrowRight size={16}/></button>
      {result?.status==="ERROR"?<p className="vc-candleplan__empty" role="status"><ShieldAlert size={16}/>{txt(ru,
        "Связь с расчётным сервисом недоступна. Цены и уровни не подставляются.",
        "Research service unavailable. No substituted levels or prices.")}</p>:null}
      {result?.status==="DONE" && !plan?<p className="vc-candleplan__empty" role="status"><ShieldAlert size={16}/>{txt(ru,
        "Свежего непрерывного ряда 15-минутных свечей нет, либо расчёт не прошёл защитные фильтры. Уровни скрыты.",
        "Fresh continuous 15-minute candles are unavailable or safety filters rejected the setup. No levels displayed.")}</p>:null}
      {plan ? <div className="vc-candleplan__research">
        <div className="vc-candleplan__source">
          <div><Activity size={16}/><b>HYPERLIQUID · 15M</b></div>
          <span>{plan.candleCount} {txt(ru,"закрытых свечей","closed bars")} · {new Date(plan.observedAt).toLocaleTimeString(ru?"ru-RU":"en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"UTC"})} UTC</span>
        </div>
        {selected ? <>
          <div className="vc-candleplan__side">{txt(ru,"Направление текущего допуска","Current admission direction")} <b>{direction}</b></div>
          <Candidate level={selected} ru={ru}/>
          <p className="vc-candleplan__warning"><ShieldAlert size={16}/>{txt(ru,
            "Риск-план требует отдельной сверки с биржевой ценой, издержками, ликвидностью и персональным лимитом. Рекомендация к исполнению НЕ сформирована.",
            "Plan requires exchange quote, fees, liquidity and personal budget review. No executable recommendation has been issued.")}</p>
        </> : <p className="vc-candleplan__empty"><Clock3 size={16}/>{txt(ru,
          "Технический ряд проверен, но для отображения уровней нет совпадающего действующего допуска и допустимой структуры. Режим наблюдения.",
          "Candle observations verified, but matching fresh admission and acceptable structure are missing. Watch-only.")}</p>}
      </div> : null}
      <div className="vc-candleplan__foot"><Layers3 size={14}/>{txt(ru,
        "Сервер не принимает разрешение на торговлю от клиента. Нет ключей бирж, прогнозов доходности или реальных ордеров.",
        "Server never accepts trade authorization from the browser. No API keys, return forecasts or live orders.")}</div>
    </div> : null}
  </section>;
}
