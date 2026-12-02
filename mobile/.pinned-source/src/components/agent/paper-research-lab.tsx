import {useMemo,useState} from "react";
import {Activity,BarChart3,FlaskConical,ShieldAlert,ShieldCheck,Layers3} from "lucide-react";
import {Bar,BarChart,Cell,CartesianGrid,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {PaperPeerComparison} from "@/components/agent/paper-peer-comparison";
import {PaperValidationPanel} from "@/components/agent/paper-validation-panel";
import {PaperForwardStudyPanel} from "@/components/agent/paper-forward-study-panel";
import {analyzeResearchRun,distributionOfTradeReturns,researchCostStress,
 sharedResearchEligibility,type ResearchRun,type ResearchSlice} from "@/domain/paper-research-lab";

const money=(n:number|null)=>n===null||!Number.isFinite(n)?"—":
  new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const pct=(n:number|null)=>n===null||!Number.isFinite(n)?"—":
  (n>0?"+":"")+n.toFixed(2)+"%";
const date=(at:number|null)=>at===null?"—":
  new Date(at).toLocaleString("en-GB",{timeZone:"UTC",day:"2-digit",month:"short",year:"2-digit"})+" UTC";
const metric=(key:string,value:string,note:string)=><div className="min-w-0 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
 <p className="text-[11px] leading-5 text-[color:var(--paper-secondary)]">{key}</p>
 <b className="mt-2 block break-words font-mono text-[clamp(1.15rem,2vw,1.8rem)] font-semibold tracking-tight text-[color:var(--paper-ink)]">{value}</b>
 <p className="mt-2 text-[10px] leading-4 text-[color:var(--paper-secondary)]">{note}</p>
</div>;
const sliceCard=(title:string,stats:ResearchSlice,ru:boolean)=><div className="min-w-0 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
 <p className="text-xs font-bold text-[color:var(--paper-ink)]">{title}</p>
 <p className="mt-1 font-mono text-[10px] text-[color:var(--paper-secondary)]">{stats.count} {ru?"закрытий":"closes"}</p>
 <div className="mt-4 grid grid-cols-2 gap-3 text-[11px]">
   <div><p className="text-[color:var(--paper-secondary)]">{ru?"Средняя доходность / сделка":"Mean net / trade"}</p><b className="mt-1 block font-mono text-sm text-[color:var(--paper-ink)]">{pct(stats.meanReturnPct)}</b></div>
   <div><p className="text-[color:var(--paper-secondary)]">{ru?"Медиана":"Median net / trade"}</p><b className="mt-1 block font-mono text-sm text-[color:var(--paper-ink)]">{pct(stats.medianReturnPct)}</b></div>
   <div><p className="text-[color:var(--paper-secondary)]">{ru?"Win rate":"Win rate"}</p><b className="mt-1 block font-mono text-sm text-[color:var(--paper-ink)]">{pct(stats.winRatePct)}</b></div>
   <div><p className="text-[color:var(--paper-secondary)]">NET PAPER P&L</p><b className="mt-1 block font-mono text-sm text-[color:var(--paper-ink)]">{money(stats.sumUsd)}</b></div>
 </div>
</div>;

export function PaperResearchLab({runs,selectedId,onSelect,ru,now}:{
  runs:ResearchRun[];selectedId:string;onSelect:(id:string)=>void;ru:boolean;now:number;
}){
 const [extraBps,setExtraBps]=useState(15);
 const selected=runs.find(r=>r.id===selectedId)??runs[0]??null;
 const cohort=useMemo(()=>selected?
   [selected,...runs.filter(r=>r.id!==selected.id&&r.symbol===selected.symbol)].slice(0,6):[],[runs,selected]);
 const receipts=useMemo(()=>cohort.map(r=>analyzeResearchRun(r,now)),[cohort,now]);
 const main=receipts[0]??null;
 const stress=main?researchCostStress(main,extraBps):null;
 const aligned=sharedResearchEligibility(receipts);
 const distro=main?distributionOfTradeReturns(main.trades):[];
 const recent=main?main.trades.slice(-30).map((t,i)=>({
   seq:Math.max(1,main.stats.count-29)+i,returnPct:t.returnPct,at:date(t.closeAt),
   reason:t.exitReason,
 })):[];

 return <section id="veto-paper-research-lab" className="space-y-4 scroll-mt-24">
   <div className="rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-7">
     <div className="flex flex-wrap items-start justify-between gap-4">
       <div className="max-w-3xl">
         <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-[color:var(--paper-secondary)]">
           <FlaskConical size={16} className="text-[color:var(--paper-brand)]"/>VETO / STRATEGY RESEARCH LAB / 07
         </p>
         <h2 className="mt-3 text-[clamp(1.7rem,3.2vw,2.7rem)] font-semibold leading-tight tracking-[-.045em] text-[color:var(--paper-ink)]">
           {ru?"Статистику — вместо красивых случайностей":"Measure the evidence. Not the luck."}
         </h2>
         <p className="mt-3 max-w-2xl text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
           "Анализ сохранённых виртуальных закрытий по нескольким стратегиям, чувствительности к расходам и более позднему отрезку. Без нарисованных сделок, лидерборда удачи или обещаний реальной прибыли.":
           "Owner-scoped recorded paper closes, fee sensitivity and later-period diagnostics across research runs. No fabricated trades, cherry-picked profit rankings or claims of live-market edge."}</p>
       </div>
       <span className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3 py-2 font-mono text-[10px] text-[color:var(--paper-secondary)]">RECORDED FILLS / READ ONLY</span>
     </div>
     <div className="mt-6 flex max-w-full gap-2 overflow-x-auto pb-1">
       {runs.length===0?<div className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-5 text-xs leading-6 text-[color:var(--paper-secondary)]">
         {ru?"Пока нет серверных Paper-экспериментов. Запусти агента и накопи закрытые виртуальные сделки.":"No server experiments yet. Start a paper agent and collect recorded closed trades."}</div>:
       runs.slice(0,15).map(r=>{
         const selectedNow=selected?.id===r.id;
         return <button type="button" aria-pressed={selectedNow} key={r.id} onClick={()=>onSelect(r.id)}
           className={"min-w-[168px] rounded-xl border p-3 text-left transition-colors "+(selectedNow?
           "border-[var(--paper-accent-border)] bg-[var(--paper-accent-muted)] text-[color:var(--paper-ink)]":
           "border-[var(--paper-border)] bg-[var(--paper-inset)] text-[color:var(--paper-secondary)] hover:border-[var(--paper-accent-border)]")}>
           <b className="block font-mono text-xs">{r.symbol} · {r.strategy.replaceAll("_"," ")}</b>
           <span className="mt-1 block text-[10px]">{r.status} · {r.fills.length} {ru?"записей":"fills"}</span>
         </button>;
       })}
     </div>
   </div>
   {main&&<>
     <div className="rounded-[19px] border border-[var(--paper-border)] bg-[var(--paper-panel)] px-5 py-4">
       <div className="flex flex-wrap items-start gap-3">
         <ShieldAlert size={20} className="mt-0.5 shrink-0 text-[color:var(--paper-warning)]"/>
         <div className="min-w-0 text-[11px] leading-6 text-[color:var(--paper-secondary)]">
           <b className="block text-xs text-[color:var(--paper-ink)]">
             {main.evidence==="NO_CLOSED_TRADES"?"NO OBSERVED CLOSED TRADES":
              main.evidence==="VERY_EARLY"?"VERY EARLY SAMPLE":
              main.evidence==="SMALL_SAMPLE"?"SMALL DESCRIPTIVE SAMPLE":
              "LATER-PERIOD CHECK AVAILABLE — NOT VERIFIED ALPHA"}
           </b>
           {ru?"Данные ограничены последними 100 виртуальными исполнениями на эксперимент. Неполные/неоднозначные BUY→CLOSE не превращаем в закрытые сделки. Метрики относятся только к сохранённому окну, не ко всей жизни счёта.":
             "Server dashboard retains the latest 100 paper fills per run. Orphan or ambiguous BUY/CLOSE pairs are not promoted to trades. Metrics cover retained records only, never account lifetime."}
           <span className="mt-1 block font-mono">{main.quality.sourceFills} FILLS · {main.stats.count} MATCHED CLOSES · {main.quality.rejected} {ru?"отклонённых":"rejected"} · {main.quality.truncated?"SOURCE CAP REACHED":"SOURCE PARTIAL WINDOW POSSIBLE"}</span>
         </div>
       </div>
     </div>
     <PaperValidationPanel cohort={main} now={now} ru={ru}/>
     <PaperForwardStudyPanel runId={main.runId} ru={ru}/>
     <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
       {metric(ru?"Закрытых сделок":"Recorded closes",String(main.stats.count),ru?"Совпадающие BUY→CLOSE":"Matched paper pairs")}
       {metric(ru?"Средняя доходность":"Mean return / trade",pct(main.stats.meanReturnPct),ru?"Чистый P&L / стоимость входа":"Net / entry capital")}
       {metric(ru?"Медиана":"Median return",pct(main.stats.medianReturnPct),ru?"Менее чувствительна к выбросам":"Robust to outliers")}
       {metric("Win rate",pct(main.stats.winRatePct),ru?"Только при ≥5 закрытиях":"Requires ≥5 closes")}
       {metric("Profit Factor",main.stats.profitFactor===null?"—":main.stats.profitFactor.toFixed(2),ru?"≥10 закрытий и наблюдённые убытки":"≥10 closes and observed losses")}
       {metric(ru?"Просадка закрытий":"Closed P&L drawdown",money(main.stats.maxClosedDrawdownUsd),ru?"Не просадка портфеля по mark-to-market":"Not portfolio mark-to-market DD")}
     </div>
     <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(310px,.85fr)]">
       <section className="min-w-0 overflow-hidden rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)]">
         <div className="p-5"><p className="flex items-center gap-2 text-xs font-bold text-[color:var(--paper-ink)]"><BarChart3 size={16} className="text-[color:var(--paper-brand)]"/>{ru?"Доходность каждой записанной сделки":"Observed net return per paper trade"}</p>
         <p className="mt-1 text-[10px] leading-5 text-[color:var(--paper-secondary)]">{ru?"Последние 30 закрытий · % от собственного номинала входа · НЕ кривая капитала":"Last 30 matched CLOSEs · % of that trade's entry cost · NOT portfolio equity"}</p></div>
         {recent.length?<div className="h-[300px] min-w-0 p-3 sm:p-5"><ResponsiveContainer width="100%" height="100%">
           <BarChart data={recent} margin={{top:8,right:8,left:0,bottom:10}}>
             <CartesianGrid vertical={false} stroke="var(--paper-grid)" strokeDasharray="2 6"/>
             <XAxis dataKey="seq" stroke="var(--paper-axis)" tick={{fontSize:10}} tickLine={false} axisLine={false}/>
             <YAxis width={51} stroke="var(--paper-axis)" tick={{fontSize:10}} tickLine={false} axisLine={false} tickFormatter={n=>Number(n).toFixed(1)+"%"}/>
             <ReferenceLine y={0} stroke="var(--paper-axis)" strokeDasharray="4 4"/>
             <Tooltip formatter={v=>[pct(Number(v)),"Recorded paper return"]} contentStyle={{background:"var(--paper-raised)",border:"1px solid var(--paper-border)",color:"var(--paper-ink)",borderRadius:12}}/>
             <Bar dataKey="returnPct" maxBarSize={24} isAnimationActive={false}>
               {recent.map((t,i)=><Cell key={i} fill={t.returnPct>=0?"var(--paper-positive)":"var(--paper-negative)"}/>)}
             </Bar>
           </BarChart></ResponsiveContainer></div>:
           <div className="flex h-56 items-center justify-center p-6 text-center text-xs text-[color:var(--paper-secondary)]">{ru?"Нет завершённых виртуальных сделок для графика":"No observed completed paper trades to plot"}</div>}
       </section>
       <section className="min-w-0 rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5">
         <p className="flex items-center gap-2 text-xs font-bold text-[color:var(--paper-ink)]"><Layers3 size={17} className="text-[color:var(--paper-brand)]"/>{ru?"Распределение результатов":"Return distribution"}</p>
         <p className="mt-1 text-[10px] leading-5 text-[color:var(--paper-secondary)]">{ru?"Частота сделок в каждой группе. Без сглаживания или заполнения пропусков.":"Number of observed closes in each return bucket. No synthetic samples."}</p>
         {main.trades.length?<div className="mt-4 space-y-2">
           {distro.map(row=><div key={row.label} className="grid grid-cols-[104px_minmax(0,1fr)_28px] items-center gap-2 text-[10px]">
             <span className="font-mono text-[color:var(--paper-secondary)]">{row.label}</span>
             <div className="h-2.5 overflow-hidden rounded-md bg-[var(--paper-inset)]">
               <div className="h-full rounded-md bg-[var(--paper-brand)]" style={{width:(row.count/main.stats.count*100)+"%"}}/>
             </div><span className="text-right font-mono text-[color:var(--paper-ink)]">{row.count}</span>
           </div>)}
         </div>:<p className="mt-8 text-xs text-[color:var(--paper-secondary)]">NO SAMPLE</p>}
         <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[var(--paper-border)] pt-4">
           <div><p className="text-[10px] text-[color:var(--paper-secondary)]">BEST TRADE</p><b className="mt-1 block font-mono text-base text-[color:var(--paper-ink)]">{pct(main.stats.bestPct)}</b></div>
           <div><p className="text-[10px] text-[color:var(--paper-secondary)]">WORST TRADE</p><b className="mt-1 block font-mono text-base text-[color:var(--paper-ink)]">{pct(main.stats.worstPct)}</b></div>
           <div><p className="text-[10px] text-[color:var(--paper-secondary)]">FIRST RECORDED CLOSE</p><b className="mt-1 block text-xs text-[color:var(--paper-ink)]">{date(main.quality.earliest)}</b></div>
           <div><p className="text-[10px] text-[color:var(--paper-secondary)]">LATEST RECORDED CLOSE</p><b className="mt-1 block text-xs text-[color:var(--paper-ink)]">{date(main.quality.latest)}</b></div>
         </div>
       </section>
     </div>
     <div className="grid gap-4 xl:grid-cols-2">
       <section className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-6">
         <p className="flex items-center gap-2 text-xs font-bold text-[color:var(--paper-ink)]"><Activity size={16} className="text-[color:var(--paper-brand)]"/>{ru?"Ранние против поздних сделок":"Earlier vs later observations"}</p>
         <p className="mt-2 text-[11px] leading-5 text-[color:var(--paper-secondary)]">{ru?
           "Заранее фиксированное разделение 70/30 по времени закрытия. Требуется ≥30 записанных закрытий. Это проверка стабильности периода, НЕ независимый forward-тест: автор мог видеть эту же историю при выборе стратегии.":
           "Fixed chronological 70/30 split requires ≥30 matched closes. This is a later-period stability diagnostic, NOT genuine out-of-sample validation: model selection may already have seen this history."}</p>
         {main.early&&main.later?<div className="mt-4 grid gap-3 sm:grid-cols-2">
           {sliceCard(ru?"Ранний период":"Earlier 70%",main.early,ru)}
           {sliceCard(ru?"Поздний период":"Later 30%",main.later,ru)}
         </div>:<div className="mt-5 flex min-h-28 items-center rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] px-4 text-xs leading-6 text-[color:var(--paper-secondary)]">
           {ru?"Для анализа более позднего отрезка необходимо минимум 30 подтверждённых закрытий. Недостающее не имитируем.":"At least 30 matched closes required for a later-period readout; missing observations are not fabricated."}
         </div>}
       </section>
       <section className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-6">
         <p className="flex items-center gap-2 text-xs font-bold text-[color:var(--paper-ink)]"><ShieldCheck size={16} className="text-[color:var(--paper-brand)]"/>{ru?"Стресс дополнительных издержек":"Incremental execution-cost stress"}</p>
         <p className="mt-2 text-[11px] leading-5 text-[color:var(--paper-secondary)]">{ru?
           "Сверху уже записанных комиссий и проскальзывания вычитаем дополнительную надбавку от номинала BUY и CLOSE. Не переписываем сохранённый P&L.":
           "Deduct EXTRA bps on BOTH recorded BUY and CLOSE notionals, on top of existing modeled costs. The saved ledger remains unchanged."}</p>
         <div className="mt-5 flex items-center justify-between text-[11px] text-[color:var(--paper-secondary)]">
           <span>ADDITIONAL / ROUND TRIP LEGS</span><b className="font-mono text-[color:var(--paper-ink)]">{extraBps} bps / LEG</b>
         </div>
         <input type="range" min="0" max="100" step="5" value={extraBps}
           aria-label={ru?"Дополнительные bps на каждую сторону":"Additional bps on each leg"}
           onChange={e=>setExtraBps(Number(e.target.value))} className="mt-3 w-full accent-[#ff553d]"/>
         <div className="mt-4 grid grid-cols-2 gap-3">
           {metric(ru?"Наблюдённый NET":"Recorded net P&L",money(stress?.sourceCount?stress.baselineUsd:null),ru?"Из сохранённых CLOSE":"From recorded CLOSEs")}
           {metric(ru?"После доп. издержек":"After cost stress",money(stress?.sourceCount?stress.stressedUsd:null),ru?"Только гипотетическая надбавка":"Hypothetical incremental cost")}
           {metric(ru?"Средняя NET / сделка":"Baseline mean / trade",pct(stress?.sourceCount?stress.baselineMeanPct:null),ru?"От стоимости входа":"Normalized to entry cost")}
           {metric(ru?"Средняя со стрессом":"Stressed mean / trade",pct(stress?.sourceCount?stress.stressedMeanPct:null),ru?"Не биржевое исполнение":"Not a live fill forecast")}
         </div>
         {stress?.changesSign&&<p role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3 text-xs leading-6 text-[color:var(--paper-warning)]">
           <ShieldAlert size={16} className="mt-1 shrink-0"/>{ru?"При этих дополнительных расходах наблюдённый положительный результат становится неположительным.":"Under this hypothetical additional cost, the observed positive aggregate becomes non-positive."}
         </p>}
       </section>
     </div>
     <section className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-6">
       <div className="flex flex-wrap items-center justify-between gap-3">
         <p className="text-xs font-bold text-[color:var(--paper-ink)]">{ru?"Соседние стратегии того же актива":"Other paper strategies / same asset"}</p>
         <span className="font-mono text-[10px] text-[color:var(--paper-secondary)]">NOT A PERFORMANCE LEADERBOARD</span>
       </div>
       <p className="mt-2 text-[11px] leading-6 text-[color:var(--paper-secondary)]">{ru?
         "Результаты разных стратегий нельзя напрямую упорядочивать, когда периоды наблюдения, объём капитала и частота сделок отличаются. Таблица описательная.":
         "Different observation windows, exposure and trade frequency make direct ranking unreliable. This table is descriptive only."}</p>
       <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-[11px]">
         <thead className="border-b border-[var(--paper-border)] text-[color:var(--paper-secondary)]">
           <tr><th className="pb-3 pr-2">RUN / STRATEGY</th><th className="pb-3 pr-2">CLOSES</th><th className="pb-3 pr-2">MEAN NET / ENTRY</th><th className="pb-3 pr-2">MEDIAN</th><th className="pb-3 pr-2">WIN RATE</th><th className="pb-3 pr-2">PERIOD</th></tr>
         </thead>
         <tbody className="text-[color:var(--paper-ink)]">{receipts.map(row=><tr key={row.runId} className="border-b border-[var(--paper-border)] font-mono">
           <td className="py-3 pr-2">{row.strategy.replaceAll("_"," ")} / {row.symbol}</td>
           <td className="py-3 pr-2">{row.stats.count}</td>
           <td className="py-3 pr-2">{pct(row.stats.meanReturnPct)}</td>
           <td className="py-3 pr-2">{pct(row.stats.medianReturnPct)}</td>
           <td className="py-3 pr-2">{pct(row.stats.winRatePct)}</td>
           <td className="py-3 pr-2 text-[color:var(--paper-secondary)]">{date(row.quality.earliest)} — {date(row.quality.latest)}</td>
         </tr>)}</tbody>
       </table></div>
       <p className="mt-3 text-[10px] leading-5 text-[color:var(--paper-secondary)]">{aligned.aligned?
         ru?"Периоды хотя бы частично пересекаются. Всё равно запрещено делать вывод о лучшей стратегии без сопоставимого экспонирования и независимого теста.":
           "Some observed windows overlap. Still not risk/exposure matched or independently validated.":
         ru?"Сопоставимость отсутствует или не доказана: "+aligned.reason:
           "Direct comparability unavailable: "+aligned.reason}</p>
     </section>
     <PaperPeerComparison cohort={main} ru={ru}/>
     <div className="flex items-start gap-3 rounded-[20px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 text-[11px] leading-6 text-[color:var(--paper-secondary)]">
       <ShieldAlert size={18} className="mt-1 shrink-0 text-[color:var(--paper-warning)]"/>
       <p>{ru?"Научная граница: даже хороший Profit Factor, поздний отрезок и устойчивость к комиссиям НЕ подтверждают будущую прибыль. Для проверки нужны заранее зафиксированные правила, полный неизменяемый журнал, независимые даты, стоимость исполнения и честные неуспешные сделки. До этого нельзя говорить о доказанном преимуществе VETO.":
         "Evidence boundary: profit factor, cost robustness and later-period performance DO NOT prove future edge. We still need preregistered rules, durable immutable outcomes, genuinely unseen dates, execution realism and negative cases before any efficacy claim."}</p>
     </div>
   </>}
 </section>;
}
