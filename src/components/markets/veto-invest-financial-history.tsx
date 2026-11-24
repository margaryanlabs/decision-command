import { useState } from "react";
import type { AnnualStatement } from "@/domain/veto-invest-filings";
import { financialHistory } from "@/domain/veto-invest-financial-history";
import { useI18n } from "@/lib/i18n";

const METRICS = [
  {key:"revenue",en:"Revenue",ru:"Выручка"},
  {key:"netIncome",en:"Net income",ru:"Чистая прибыль"},
  {key:"freeCashFlow",en:"Free cash flow",ru:"Свободный денежный поток"},
] as const;
export function VetoInvestFinancialHistory({statements}:{statements:readonly AnnualStatement[]}){
  const {locale}=useI18n();
  const ru=locale==="ru";
  const [metric,setMetric]=useState<(typeof METRICS)[number]["key"]>("revenue");
  const rows=financialHistory(statements);
  const money=new Intl.NumberFormat(locale,{style:"currency",currency:"USD",notation:"compact",maximumFractionDigits:2});
  const pct=new Intl.NumberFormat(locale,{style:"percent",maximumFractionDigits:1});
  const format=(n:number|null)=>n===null?"—":money.format(n);
  const scale=Math.max(1,...rows.map(row=>Math.abs(row[metric]??0)));
  return <section className="veto-invest-history" aria-labelledby="veto-invest-history-title">
    <header><div><small>VETO / COMPANY INTELLIGENCE</small><h2 id="veto-invest-history-title">{ru?"Финансовая динамика":"Financial history"}</h2>
      <p>{ru?"До пяти завершённых финансовых лет · отчётность SEC · USD":"Up to five completed fiscal years · SEC filings · USD"}</p></div></header>
    {rows.length?<><div className="veto-invest-history__metrics" role="group" aria-label={ru?"Показатель графика":"Chart metric"}>
      {METRICS.map(item=><button key={item.key} type="button" aria-pressed={metric===item.key} onClick={()=>setMetric(item.key)}>{ru?item.ru:item.en}</button>)}
    </div>
    <div className="veto-invest-history__bars" aria-hidden="true">
      {rows.map(row=>{const n=row[metric];return <div key={row.end} className="veto-invest-history__barrow"><span>{row.end}</span><div className="veto-invest-history__track">
        {n!==null&&<i data-negative={n<0} style={{width:(Math.abs(n)/scale*50)+"%"}}/>}</div><strong>{format(n)}</strong></div>;})}
    </div>
    <div className="veto-invest-history__table" tabIndex={0} role="region" aria-label={ru?"Таблица годовых показателей":"Annual figures table"}>
      <table><thead><tr><th scope="col">{ru?"Период":"Fiscal end"}</th><th scope="col">{ru?"Выручка":"Revenue"}</th><th scope="col">{ru?"Чистая прибыль":"Net income"}</th><th scope="col">FCF</th><th scope="col">{ru?"Чистая маржа":"Net margin"}</th><th scope="col">SEC</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.end}><th scope="row">{row.end}</th><td>{format(row.revenue)}</td><td>{format(row.netIncome)}</td><td>{format(row.freeCashFlow)}</td><td>{row.netMargin===null?"—":pct.format(row.netMargin)}</td>
        <td><a href={row.filingUrl} target="_blank" rel="noopener noreferrer">{row.filed} ↗</a></td></tr>)}</tbody></table>
    </div>
    <p>{ru?"Прочерк означает отсутствие подтверждённого показателя. Прошлые периоды могут содержать уточнения из последующих отчётов. FCF = операционный поток минус капитальные затраты.":"A dash means no verified figure. Earlier periods may include revisions from later filings. FCF = operating cash flow less capital expenditure."}</p></>:<p role="status">{ru?"Сопоставимые годовые данные пока недоступны.":"Comparable annual data are not available."}</p>}
  </section>;
}
