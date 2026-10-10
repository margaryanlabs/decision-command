import { Activity, Binary, Clock4, FlaskConical, ShieldCheck } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { calculateMr03, MR03_CONTROL_SHIFTS } from "@/domain/research-mr03-synchrony";
import type { Mr02Input, Mr02Report } from "@/domain/research-mr02-cross-asset";
import { useI18n } from "@/lib/i18n";
import "./research-synchrony-mr03.css";

export function ResearchSynchronyMr03({
  inputs,report,now,
}:{
  inputs:readonly Mr02Input[];report:Mr02Report;now:number;
}){
  const {locale}=useI18n();
  const ru=locale==="ru";
  const result=calculateMr03(inputs,report,now);
  const ready=result.status==="EXPLORATORY";
  const rows=result.pairResults.filter(p=>p.observedOverlap!==null).map(p=>({
    pair:p.pair,observed:p.observedOverlap,control:p.shiftedMean,
  }));
  return <section className="mr03" aria-label={ru?"MR-03: проверка синхронности рынков":"MR-03: market synchrony investigation"}>
    <div className="mr03__head">
      <div className="mr03__title">
        <span className="mr03__label"><FlaskConical size={15}/> FINANCIAL FRONTIER / EXPERIMENT MR-03</span>
        <h3>{ru?"Совпадение или закономерность?":"Coincidence or pattern?"}</h3>
        <p>{ru
          ?"Сравниваем, как часто BTC, ETH и SOL переходят в WAIT в одну и ту же завершённую минуту UTC. Проверяем совпадения на 12 фиксированных сдвигах времени — отрицательный контроль, а не доказательство предсказательной силы."
          :"Count same-minute UTC WAIT-state arrivals in BTC, ETH and SOL. Contrast with 12 precommitted circular time shifts — a descriptive negative control, not proof of predictability."}</p>
      </div>
      <div className="mr03__verdict">
        <span><Activity size={13}/>{ru?"СТАТУС ЭКСПЕРИМЕНТА":"EXPERIMENT STATUS"}</span>
        <strong data-ready={ready}>{result.status.replaceAll("_"," ")}</strong>
        <small>{ru?"Только исследовательские наблюдения":"Observational research only"}</small>
      </div>
    </div>
    <div className="mr03__map">
      <header><span><Binary size={15}/> {ru?"ШКАЛА ПОМИНУТНЫХ СОБЫТИЙ WAIT":"PER-MINUTE WAIT ENTRIES"}</span><span>60 MIN · COMPLETE UTC MINUTES</span></header>
      {result.markets.map(m=><div className="mr03__row" key={m.symbol}>
        <div className="mr03__rowlabel"><b>{m.symbol}</b><span>{m.waitEntryMinutes===null?"—":m.waitEntryMinutes} {ru?"минут с WAIT":"WAIT minutes"}</span></div>
        <div className="mr03__cells" role="img" aria-label={m.symbol+" recorded WAIT-state minute cells"}>
          {m.minuteCells.map((state,i)=><span key={i} className="mr03__cell" data-event={state===null?"missing":state===1?"observed":"none"} title={state===null?"No verified source":state===1?"Observed WAIT entry":"No WAIT entry observed"}/>)}
        </div>
      </div>)}
      <footer><span><i className="mr03__legend-observed"/>{ru?"Зафиксированное событие":"Recorded event"}</span><span><i className="mr03__legend-neutral"/>{ru?"Без события":"No event"}</span><span><i className="mr03__legend-missing"/>{ru?"Нет данных":"Unknown source"}</span></footer>
    </div>
    <div className="mr03__comparison">
      <div className="mr03__chart">
        <div className="mr03__charttitle"><strong>{ru?"Реальные совпадения и отрицательный контроль":"Observed overlaps vs shifted controls"}</strong><span>{MR03_CONTROL_SHIFTS.length} FIXED PHASE SHIFTS</span></div>
        {ready?<div className="mr03__chartcanvas" role="img" aria-label="Observed same-minute WAIT overlaps compared with precommitted shifted control means">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{top:16,right:10,bottom:5,left:0}} barGap={5}>
              <CartesianGrid stroke="rgba(255,255,255,.08)" strokeDasharray="4 6" vertical={false}/>
              <XAxis dataKey="pair" tick={{fill:"#b8c0cc",fontSize:11}} axisLine={false} tickLine={false}/>
              <YAxis allowDecimals={false} tick={{fill:"#9ba9b8",fontSize:10}} axisLine={false} tickLine={false} width={37}/>
              <Tooltip formatter={(value,name)=>[value,String(name)]} contentStyle={{background:"#12181f",border:"1px solid #37414b",borderRadius:12,fontSize:11}}/>
              <Legend iconSize={9} wrapperStyle={{fontSize:10}}/>
              <Bar dataKey="observed" name={ru?"Фактически":"Observed"} fill="#ff9078" radius={[5,5,0,0]} isAnimationActive={false}/>
              <Bar dataKey="control" name={ru?"Средний контроль":"Shifted mean"} fill="#a0b7c4" radius={[5,5,0,0]} isAnimationActive={false}/>
            </BarChart>
          </ResponsiveContainer>
        </div>:<div className="mr03__nodata"><Clock4 size={23}/>
          {result.status==="CONNECTING"?(ru?"Сверяем источники…":"Validating sources…"):result.status==="LOW_EVENTS"?(ru?"Недостаточно переходов WAIT для контрольного сравнения.":"Insufficient WAIT arrivals for the control comparison."):
            ru?"Нет полной подтверждённой тройки источников. График не строится.":"Complete source evidence is unavailable. No chart is manufactured."}</div>}
      </div>
      <div className="mr03__method">
        <span className="mr03__methodlabel">MR-03 / PRECOMMITTED CONTROL</span>
        <strong>{ru?"Правила эксперимента":"Investigation rules"}</strong>
        <div className="mr03__methodline"><span>WINDOW</span><b>60 × 1 MIN UTC</b></div>
        <div className="mr03__methodline"><span>EVENT</span><b>WAIT ARRIVAL / BINARY</b></div>
        <div className="mr03__methodline"><span>{ru?"КОНТРОЛЬ":"CONTROLS"}</span><b>{MR03_CONTROL_SHIFTS.length} CIRCULAR SHIFTS</b></div>
        <div className="mr03__methodline"><span>{ru?"МИНИМУМ":"MINIMUM"}</span><b>5 WAIT MIN / ASSET</b></div>
        <div className="mr03__methodline"><span>SCIENTIFIC AUTHORITY</span><b>NOT VALIDATED</b></div>
        <div className="mr03__note"><ShieldCheck size={17}/><p>{ru
          ?"Это исследование совместного появления состояний, а не торговая стратегия. Сдвиги сохраняют внутрыночные пачки событий, но не гарантируют независимость. Разница совпадений не является p-value, торговой альфой или причинным эффектом."
          :"This compares co-occurring state events, not trading strategies. Shifts preserve within-market bursts but don't establish independence. Excess overlap is neither a p-value, validated alpha, nor a causal effect."}</p></div>
      </div>
    </div>
  </section>;
}
