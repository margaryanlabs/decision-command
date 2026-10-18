import { BarChart3, CalendarDays, CircleAlert, CircleCheck, ReceiptText, Shield } from "lucide-react";
import { useMemo } from "react";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import { useI18n } from "@/lib/i18n";
import {
  aggregateFrictionStudy, FRICTION_PROTOCOL,
  type FrictionStressRow,
} from "@/domain/discovery-friction-study";
import type { ResearchCase, ResearchOutcome } from "@/domain/discovery-research-scorecard";
import "./discovery-friction-panel.css";

export function DiscoveryFrictionPanel({
  cases,outcomes,
}:{
  cases:ResearchCase[];
  outcomes:ResearchOutcome[];
}){
  const {locale}=useI18n();
  const ru=locale==="ru";
  const results=usePublicEvidence<FrictionStressRow>(
    "/veto_discovery_sr_friction_stress?select=hypothesis_id,protocol,friction_bps,gross_directional_move_pct,after_assumed_friction_pct,status,cohort,registered_at&order=assessed_at.desc&limit=300",
    30_000,
  );
  const aggregates=useMemo(
    ()=>aggregateFrictionStudy(cases,outcomes,results.rows),
    [cases,outcomes,results.rows],
  );
  const badTransport=results.transport==="MISSING_ENV"||results.transport==="DEGRADED";
  return <div className="veto-friction" aria-labelledby="veto-friction-title">
    <div className="veto-friction__head">
      <div>
        <div className="veto-friction__eyebrow"><ReceiptText size={14}/> VETO / RESEARCH FRICTION STRESS / 03</div>
        <h4 id="veto-friction-title">{ru?"Выдерживают ли гипотезы условные издержки?":"Do hypotheses withstand assumed costs?"}</h4>
        <p>{ru
          ?"Три неизменные модели суммарных условных издержек на круг: 10, 25 и 50 базисных пунктов. Проверка только ценовых направлений UP/DOWN — без исполнения ордеров."
          :"Three precommitted total round-trip friction stress levels: 10, 25 and 50 basis points. Directional UP/DOWN research only; no execution or realized fills."}</p>
      </div>
      <span className="veto-friction__label"><Shield size={15}/> {ru?"ЧУВСТВИТЕЛЬНОСТЬ, НЕ P&L":"SENSITIVITY, NOT P&L"}</span>
    </div>
    {badTransport?<div className="veto-friction__error" role="status"><CircleAlert size={16}/>
      {ru?"Серверная статистика издержек сейчас недоступна. Результаты не показаны.":"Server-side cost research unavailable; suppressing unverified statistics."}
    </div>:<div className="veto-friction__grid">
      {aggregates.map(item=><article className="veto-friction__card" key={item.tierBps}>
        <div className="veto-friction__tier">
          <span>{ru?"УСЛОВНЫЕ ИЗДЕРЖКИ":"ASSUMED ROUND TRIP"}</span>
          <strong>{item.tierBps} <small>BPS</small></strong>
          <em>{(item.tierBps/100).toLocaleString(ru?"ru-RU":"en-US",{maximumFractionDigits:2})}%</em>
        </div>
        <div className="veto-friction__data">
          <div><span>{ru?"НАБЛЮДЕНИЙ":"OUTCOMES"}</span><b>{item.observed}</b></div>
          <div><span>{ru?"ОСТАЛОСЬ ВЫШЕ НУЛЯ":"ABOVE ZERO"}</span><b>{item.aboveZero}</b></div>
          <div><span>{ru?"НЕ ВЫШЕ НУЛЯ":"NOT ABOVE ZERO"}</span><b>{item.notAboveZero}</b></div>
          <div><span>{ru?"КАЛЕНДАРНЫХ НЕДЕЛЬ":"CALENDAR WEEKS"}</span><b>{item.distinctWeeks}</b></div>
        </div>
        <div className="veto-friction__cohort">
          <CalendarDays size={14}/>
          <span>{ru?"Исследование / контроль по неделям":"Exploration / preassigned validation weeks"}</span>
          <b>{item.exploration} / {item.validation}</b>
        </div>
        <div className="veto-friction__rate">
          {item.sampleReady?<CircleCheck size={16}/>:<CircleAlert size={16}/>}
          <div>
            <small>{ru?"ДОЛЯ ВЫШЕ УСЛОВНОГО НУЛЯ":"DESCRIPTIVE POSITIVE SHARE"}</small>
            <strong>{item.descriptiveRate===null?"N < 30 / < 3 WEEKS":(item.descriptiveRate*100).toFixed(1)+"%"}</strong>
          </div>
        </div>
        <div className="veto-friction__median">
          <span>{ru?"МЕДИАНА ДВИЖЕНИЯ ПОСЛЕ УСЛОВНЫХ ИЗДЕРЖЕК":"MEDIAN MOVE AFTER ASSUMED FRICTION"}</span>
          <strong>{item.medianNetPriceMovePct===null?"—":(item.medianNetPriceMovePct>0?"+":"")+item.medianNetPriceMovePct.toFixed(3)+" pp"}</strong>
        </div>
      </article>)}
    </div>}
    <div className="veto-friction__bounds">
      <div><BarChart3 size={17}/><strong>{ru?"ПРОТОКОЛ И ОГРАНИЧЕНИЯ":"PROTOCOL & LIMITATIONS"}</strong></div>
      <p>{ru
        ?"Результат = изменение цены по заранее зафиксированному направлению минус 0,10% / 0,25% / 0,50%. Это СЦЕНАРИИ, а не реальные комиссии или проскальзывание. Funding, спред, ограничение ликвидности, короткие позиции и исполнение заявок НЕ проверены. Гипотезы ABSOLUTE исключены — направленной сделки они не предполагают."
        :"Result = frozen directional price move minus 0.10% / 0.25% / 0.50%. These are scenarios, NOT actual fees or slippage. Funding, spread, order-book liquidity, short mechanics and order fills remain unverified. ABSOLUTE movement cases are excluded because they imply no trade direction."}</p>
      <p>{ru
        ?"Исследовательская и контрольная группы разделены по чётности календарной ISO-недели, а не путём выбора успешных наблюдений. Это не слепая независимая выборка. Проценты не показываются, пока нет ≥30 наблюдений минимум в трёх отдельных календарных неделях. Один источник, зависимость активов и подбор модели сохраняют риск самообмана."
        :"Research and validation-week cohorts are preassigned by ISO calendar week parity, not chosen for their outcome. This is NOT a blinded independent holdout. Rates remain hidden until ≥30 observations across ≥3 separate calendar weeks. Single-source, correlated assets and model selection remain serious confounders."}</p>
      <small>{FRICTION_PROTOCOL} · {ru?"НЕ ТОРГОВЫЙ СИГНАЛ":"NOT A TRADE SIGNAL"} · {ru?"ПОСЛЕДНИЕ 100 КЕЙСОВ":"LATEST 100 CASES ONLY"}</small>
    </div>
  </div>;
}
