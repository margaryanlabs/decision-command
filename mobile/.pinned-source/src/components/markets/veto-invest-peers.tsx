import {useEffect,useRef,useState} from "react";
import {compareAnnualPeers,type PeerRecord} from "@/domain/veto-invest-peers";
import {useI18n} from "@/lib/i18n";
const labels={operatingMargin:["Operating margin","Операционная маржа"],netMargin:["Net margin","Чистая маржа"],freeCashFlowMargin:["FCF margin","Маржа FCF"],liabilitiesToAssets:["Liabilities / assets","Обязательства / активы"]} as const;
export function VetoInvestPeers({base}:{base:PeerRecord}){
  const {locale}=useI18n(),ru=locale==="ru";
  const tr=(en:string,translated:string)=>ru?translated:en;
  const [ticker,setTicker]=useState(""),[peer,setPeer]=useState<PeerRecord|null>(null),[status,setStatus]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
  const compare=async()=>{
    const symbol=ticker.trim().toUpperCase();
    if(!/^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(symbol)||symbol===base.issuer.symbol||active.current)return;
    const c=new AbortController();active.current=c;setPeer(null);setStatus("loading");
    try{
      const response=await fetch("/api/charts-invest-filings?"+new URLSearchParams({symbol}),{signal:c.signal,headers:{Accept:"application/json"}});
      const data=await response.json() as PeerRecord & {ok?:boolean};
      if(!response.ok||data.ok!==true||data.issuer?.symbol!==symbol||!Array.isArray(data.statements)||data.issuer.cik===base.issuer.cik)throw Error("PEER_UNAVAILABLE");
      if(active.current===c){setPeer(data);setStatus("ready");}
    }catch{if(active.current===c)setStatus("error");}
    finally{if(active.current===c)active.current=null;}
  };
  let result:ReturnType<typeof compareAnnualPeers>=null;
  if(peer){try{result=compareAnnualPeers(base,peer,new Date().toISOString().slice(0,10));}catch{/* Invalid payload is not a comparison. */}}
  const format=new Intl.NumberFormat(locale,{style:"percent",maximumFractionDigits:2});
  const pp=new Intl.NumberFormat(locale,{maximumFractionDigits:2,signDisplay:"exceptZero"});
  return <section className="veto-invest-filings__valuation veto-invest-peers" aria-label={tr("Peer comparison","Сравнение компаний")}>
    <h2>{tr("Peer comparison","Сравнение компаний")}</h2>
    <p>{tr("Compare annual SEC financial ratios. Choose a company with a comparable business model; the tool does not infer sector membership or market valuation.","Сравните годовые финансовые показатели SEC. Выберите компанию с сопоставимой бизнес-моделью: инструмент не определяет отрасль и рыночную оценку автоматически.")}</p>
    <form onSubmit={e=>{e.preventDefault();void compare();}} className="veto-invest-filings__inputs">
      <label>{tr("Peer SEC ticker","Тикер компании SEC")}<input value={ticker} maxLength={12} required pattern="[A-Z0-9][A-Z0-9.\\-]{0,11}" disabled={status==="loading"} onChange={e=>{setTicker(e.target.value.toUpperCase());setPeer(null);setStatus("idle");}}/></label>
      <button type="submit" disabled={status==="loading"||!ticker||ticker===base.issuer.symbol}>{status==="loading"?tr("Loading…","Загрузка…"):tr("Compare","Сравнить")}</button>
    </form>
    {status==="error"&&<p role="status">{tr("Peer filings are unavailable or issuer identity could not be matched.","Отчётность недоступна или эмитент не подтверждён.")}</p>}
    {status==="ready"&&!result&&<p role="status">{tr("No comparable annual period within 45 days of the base fiscal year-end.","Нет сопоставимого годового периода в пределах 45 дней от конца базового финансового года.")}</p>}
    {result&&peer&&<><div className="veto-invest-peers__dates"><div><strong>{base.issuer.symbol}</strong> · {result.base.end}<a href={result.base.filingUrl} target="_blank" rel="noopener noreferrer">SEC ↗</a></div><div><strong>{peer.issuer.symbol}</strong> · {result.peer.end}<a href={result.peer.filingUrl} target="_blank" rel="noopener noreferrer">SEC ↗</a></div></div>
    <p>{tr("Fiscal year-end gap:","Разница дат окончания года:")} {result.periodGapDays} {tr("days","дн.")}</p>
    <div className="veto-invest-peers__metrics">{result.rows.map(row=><article key={row.metric}><h3>{labels[row.metric][ru?1:0]}</h3><dl><div><dt>{base.issuer.symbol}</dt><dd>{row.base===null?"—":format.format(row.base)}</dd></div><div><dt>{peer.issuer.symbol}</dt><dd>{row.peer===null?"—":format.format(row.peer)}</dd></div><div><dt>{tr("Difference","Разница")}</dt><dd>{row.difference===null?"—":pp.format(row.difference)+" "+tr("pp","п.п.")}</dd></div></dl></article>)}</div>
    <p>{tr("Ratios use reported annual USD data. Missing values are not zero; different accounting policies and fiscal dates may affect comparability.","Коэффициенты основаны на годовой отчётности в USD. Пропуски не заменяются нулём; различия учётной политики и финансовых периодов влияют на сопоставимость.")}</p></>}
  </section>;
}
