import {Activity,ShieldCheck,ArrowUpRight} from "lucide-react";
import type {EyeMarketReport,EyeMarketLoadState} from "@/domain/eye-lite-market";
import {atlasSentinelObservation} from "@/domain/veto-atlas-sentinel-observation";
import {atlasSentinelCoverage} from "@/domain/veto-atlas-sentinel-coverage";
import {atlasAlignedVolatility} from "@/domain/veto-atlas-aligned-volatility";
import "./veto-atlas-sentinel.css";

export function VetoAtlasSentinel({report,state,now,ru,onRefresh}:{report:EyeMarketReport;state:EyeMarketLoadState;now:number;ru:boolean;onRefresh:()=>void}){
 const view=atlasSentinelObservation(report,state,now);
 const b=view.breadth;
 const coverage=atlasSentinelCoverage(report,state,now).coverage;
 const aligned=atlasAlignedVolatility(report,state,now).comparison;
 const utc=(n:number)=>new Date(n).toISOString().slice(0,19).replace("T"," ")+" UTC";
 const fmt=(n:number)=>new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumFractionDigits:2,signDisplay:"exceptZero"}).format(n)+"%";
 return <section id="atlas-sentinel" className="atlas-sentinel" data-atlas-sentinel={view.state} aria-label="VETO SENTINEL">
  <header><div><small><Activity size={15} aria-hidden="true"/> VETO SENTINEL / RESEARCH</small><h2>{ru?"Рыночная ширина и системный риск":"Market breadth and systemic risk"}</h2></div><button type="button" className="vi-action" disabled={state==="loading"} onClick={onRefresh}>{ru?"Обновить снимок":"Refresh snapshot"}</button></header>
  <p>{ru?"Описательная выборка перпетуалов Hyperliquid, не глобальный рынок. Изменения за 24 часа не являются корреляцией, вероятностью кризиса или оценкой системного риска.":"Descriptive sample of Hyperliquid perpetuals, not the global market. 24-hour changes are not correlation, crisis probability or a systemic risk estimate."}</p>
  {b&&view.observedAt!==null?<><div className="atlas-sentinel-counts"><div><small>{ru?"Контрактов в выборке":"Contracts in sample"}</small><strong>{b.count}</strong></div><div><small>{ru?"Снижение":"Declining"}</small><strong>{b.down}</strong></div><div><small>{ru?"Рост":"Advancing"}</small><strong>{b.up}</strong></div><div><small>{ru?"Без изменения":"Unchanged"}</small><strong>{b.flat}</strong></div></div>
  <div className="atlas-breadth-bar" role="img" aria-label={(ru?"Снижение, рост, без изменений: ":"Declining, advancing, unchanged: ")+[b.down,b.up,b.flat].join(", ")}><span data-direction="down" style={{flex:b.down}}/><span data-direction="up" style={{flex:b.up}}/><span data-direction="flat" style={{flex:b.flat}}/></div>
  <dl className="atlas-sentinel-range"><div><dt>{ru?"Минимальное изменение":"Minimum change"}</dt><dd>{fmt(b.minChangePct)}</dd></div><div><dt>{ru?"Медиана":"Median"}</dt><dd>{fmt(b.medianChangePct)}</dd></div><div><dt>{ru?"Максимальное изменение":"Maximum change"}</dt><dd>{fmt(b.maxChangePct)}</dd></div></dl>
  <small>Hyperliquid · <time dateTime={new Date(view.observedAt).toISOString()}>{new Date(view.observedAt).toISOString().slice(0,19).replace("T"," ")} UTC</time> · {ru?"Только отображаемая выборка":"Displayed sample only"}</small></>:<p role="status">{ru?"Нет актуальной сопоставимой выборки. Значения не подставляются.":"No current comparable sample. Values are not substituted."} · {view.reason}</p>}
  <section data-atlas-sentinel-coverage aria-label={ru?"Покрытие наблюдений":"Observation coverage"}>
   <h3>{ru?"Открытый интерес, funding и волатильность":"Open interest, funding and volatility"}</h3>
   {coverage?<><dl className="atlas-sentinel-range">
    <div><dt>{ru?"Медиана OI / оборот 24ч":"Median OI / 24h volume"}</dt><dd>{coverage.turnover.medianOiToVolume24h===null?"—":coverage.turnover.medianOiToVolume24h.toPrecision(3)}</dd><small>{coverage.turnover.count}/{coverage.count} · {ru?"нулевой оборот":"zero volume"}: {coverage.turnover.zeroVolume} · {ru?"ошибки отношения":"invalid ratio"}: {coverage.turnover.invalidRatio}</small></div>
    <div><dt>{ru?"Знак funding (+ / − / 0)":"Funding sign (+ / − / 0)"}</dt><dd>{coverage.funding.positive} / {coverage.funding.negative} / {coverage.funding.flat}</dd><small>{ru?"Интервал не подтверждён":"Interval unverified"}</small></div>
    <div><dt>{ru?"Медиана наблюдаемой RV 24ч":"Median observed 24h RV"}</dt><dd>{coverage.volatility.median24hPct===null?"—":fmt(coverage.volatility.median24hPct)}</dd><small>{coverage.volatility.count}/{coverage.count} · {ru?"нет данных":"missing"}: {coverage.volatility.missing} · {ru?"вне окна свежести":"outside freshness window"}: {coverage.volatility.stale}</small></div>
   </dl><p>{ru?"OI / оборот не измеряет кредитное плечо или глубину ликвидности. Окна волатильности не сверены между контрактами. Не допуск LVI/LCX/SRI.":"OI / volume does not measure leverage or liquidity depth. Volatility windows are not verified as aligned across contracts. Not LVI/LCX/SRI admission."}</p></>:<p role="status">{ru?"Нет актуального источника для этих показателей.":"No current source for these metrics."}</p>}
  </section>
  <section data-atlas-aligned-volatility aria-label={ru?"Сопоставимая волатильность":"Aligned volatility"}>
   <h3>{ru?"Сопоставимая волатильность · 24ч":"Aligned volatility · 24h"}</h3>
   {aligned?<><p>{ru?"Последнее закрытое часовое окно, только инструменты с согласованными метаданными квитанции.":"Latest closed hourly window, instruments with matching receipt metadata only."}</p>
    <small>{utc(aligned.firstCloseAt)} — {utc(aligned.lastCloseAt)}</small>
    <dl className="atlas-sentinel-range">
     <div><dt>{ru?"Сопоставимые инструменты":"Aligned instruments"}</dt><dd>{aligned.counts.aligned}/{aligned.count}</dd></div>
     <div><dt>{ru?"Медиана RV":"Median RV"}</dt><dd>{aligned.stats?fmt(aligned.stats.median24hPct):"—"}</dd></div>
     <div><dt>{ru?"Диапазон RV":"RV range"}</dt><dd>{aligned.stats?fmt(aligned.stats.min24hPct)+" — "+fmt(aligned.stats.max24hPct):"—"}</dd></div>
    </dl>
    <p>{ru?"Нет данных":"Missing"}: {aligned.counts.missing} · {ru?"Устарели или будущая метка":"Stale or future receipt"}: {aligned.counts.stale} · {ru?"Без квитанции":"No receipt"}: {aligned.counts.legacy} · {ru?"Другое окно":"Other window"}: {aligned.counts.otherWindow}</p>
    {!aligned.stats&&<p role="status">{ru?"Для сравнения нужны минимум два инструмента в одном последнем окне.":"Comparison requires at least two instruments in the latest window."}</p>}
    <details><summary>{ru?"Состав выборки и квитанции":"Sample and receipts"}</summary>{aligned.items.map(m=><div key={m.symbol}><strong>{m.symbol} · {fmt(m.value)}</strong><br/><small>{m.receiptSha256}</small></div>)}</details>
   </>:<p role="status">{ru?"Нет актуального снимка.":"No current snapshot."}</p>}
   <p>{ru?"Хеши не перепроверены клиентом. Права не проверены. Не корреляция, не MCI или SRI.":"Hashes not reverified by client. Rights unreviewed. Not correlation, MCI or SRI."}</p>
  </section>
  <div className="atlas-sentinel-boundary"><ShieldCheck size={19} aria-hidden="true"/><div><strong>{ru?"SRI · системный риск не оценён":"SRI · systemic risk not assessed"}</strong><p>{ru?"Не подтверждены полный набор исходных доказательств, права, независимая калибровка и работа фонового наблюдателя. Без оценки вероятности, алерта или разрешения на сделку.":"Complete source evidence, rights, independent calibration and observer operation are not established. No probability estimate, alert or trading authority."}</p></div></div>
  <a className="vi-action" href="#atlas-sentinel-evidence">{ru?"Допуск доказательств SENTINEL":"SENTINEL evidence readiness"} <ArrowUpRight size={14} aria-hidden="true"/></a>
  <a className="vi-action" href="#veto-eye-impact-research">{ru?"Исследовать связи и измерения":"Inspect relationships and measurements"} <ArrowUpRight size={14} aria-hidden="true"/></a>
 </section>;
}
