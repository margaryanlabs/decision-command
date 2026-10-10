import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight, CalendarClock, Check, Clock3, Database, LockKeyhole, Microscope,
  ShieldAlert, ShieldCheck, Workflow,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import { projectMr05, type Mr05Hour, type Mr05Protocol, MR05_ID } from "@/domain/research-mr05-prospective";
import { useI18n } from "@/lib/i18n";
import "./prospective-research-mr05.css";

function utc(value:string|number|null,ru:boolean){
  return value===null?"—":new Date(value).toLocaleString(ru?"ru-RU":"en-US",{
    timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",
  })+" UTC";
}
const pairNames=["BTC-ETH","BTC-SOL","ETH-SOL"] as const;
const pairColors={"BTC-ETH":"#ff9581","BTC-SOL":"#a8c6d0","ETH-SOL":"#9dd2b3"} as const;
export function ProspectiveResearchMr05({compact=false}:{compact?:boolean}){
  const {locale}=useI18n(),ru=locale==="ru";
  const protocol=usePublicEvidence<Mr05Protocol>(
    "/veto_research_mr05_protocol?select=protocol_id,registered_at,first_window_start,source_class,preregistration_class,frozen_controls,independently_replicated,statistically_validated,trading_enabled&protocol_id=eq."+MR05_ID+"&limit=1",
    60_000,
  );
  const hours=usePublicEvidence<Mr05Hour>(
    "/veto_research_mr05_hourly?select=protocol_id,window_start,window_end,captured_at,source_status,observed_sources,source_signed,statistically_validated,trading_enabled&order=window_start.desc&limit=48",
    60_000,
  );
  const transport=protocol.transport==="CONNECTING"||hours.transport==="CONNECTING"
    ?"CONNECTING":protocol.transport!=="LIVE"?protocol.transport:
      hours.transport==="EMPTY"?"LIVE":hours.transport;
  const report=projectMr05(protocol.rows[0]??null,hours.rows,transport);
  const [selectedPair,setSelectedPair]=useState<typeof pairNames[number]>("BTC-ETH");
  const [expanded,setExpanded]=useState(false);
  const trend=report.rows.map(r=>{
    const p=r.pairs?.find(p=>p.pair===selectedPair);
    return{
      at:r.at,
      time:new Date(r.at).toLocaleTimeString(ru?"ru-RU":"en-US",{timeZone:"UTC",hour:"2-digit",minute:"2-digit"}),
      observed:p?.observed??null,
      control:p?.controlMean??null,
      excess:p?.excess??null,
      status:r.sourceStatus,
    };
  });
  const latest=report.rows.at(-1)??null;
  const sourceStatus=report.stage==="CONNECTING"?(ru?"Проверяем регистрацию…":"Checking registration…"):
    report.stage==="NOT_REGISTERED"?(ru?"Регистрация отсутствует":"Protocol not registered"):
    report.stage==="UNTRUSTED"?(ru?"Данные недостоверны":"Evidence unavailable"):
    report.stage==="AWAITING_FIRST_FUTURE_HOUR"?(ru?"Ожидаем первого будущего часа":"Awaiting first future hour"):
    report.stage==="SOURCE_QUALITY_HOLD"?(ru?"Проверка качества данных":"Source quality hold"):
    ru?"Накопление наблюдений":"Prospective observations";
  const evidence=report.completeWindows>0;
  return <section id="mr05-prospective" className={"mr05"+(compact?" mr05--compact":"")} aria-label="MR-05 DB-clock prospective research">
    <div className="mr05-head">
      <div className="mr05-head__copy">
        <div className="mr05-eyebrow"><CalendarClock size={17}/> FINANCIAL FRONTIER / MR-05 / PROSPECTIVE RESEARCH</div>
        <h2>{ru?"Будущее нельзя подменить прошлым.":"The future cannot be backfilled."}</h2>
        <p>{ru?
          "Правила исследования заранее сохранены в базе VETO с серверным временем. Каждый полный час должен породить отдельный неизменяемый снимок новых наблюдений. Только эти снимки допускаются к сравнению; старые графики MR-04 не проходят как новые открытия.":
          "The fixed protocol is stored with VETO's database timestamp before the first eligible observation hour. Each complete future hour receives an append-only server capture. Earlier MR-04 history cannot count as new evidence."}</p>
      </div>
      <div className="mr05-status">
        <div><Clock3 size={15}/><span>{ru?"ФАКТИЧЕСКИЙ СТАТУС":"OBSERVED RUN STATUS"}</span></div>
        <strong data-stage={report.stage}>{sourceStatus}</strong>
        <small>{ru?"Не путаем расписание и выполненную работу":"Configured schedule is not proof of completed execution"}</small>
      </div>
    </div>
    <div className="mr05-contract">
      <div><span>{ru?"ЗАРЕГИСТРИРОВАНО В БАЗЕ":"DB-CLOCK REGISTRATION"}</span><strong>{utc(report.dbRegisteredAt,ru)}</strong><small>{ru?"Не пользовательские часы":"Server receipt, not browser time"}</small></div>
      <div><span>{ru?"ПЕРВЫЙ ДОПУСТИМЫЙ ЧАС":"FIRST ELIGIBLE UTC HOUR"}</span><strong>{utc(report.firstEligibleWindow,ru)}</strong><small>{ru?"Ранее наблюдавшиеся записи исключены":"Earlier history excluded"}</small></div>
      <div><span>{ru?"СНИМКОВ СОХРАНЕНО":"APPEND-ONLY HOURLY SNAPSHOTS"}</span><strong>{report.capturedWindows}</strong><small>{ru?"Фактически сохранённые, а не запланированные":"Actually stored, never scheduled guesses"}</small></div>
      <div><span>{ru?"ЧАСОВ С ПОЛНЫМИ ИСТОЧНИКАМИ":"COMPLETE SOURCE HOURS"}</span><strong>{report.completeWindows}</strong><small>{ru?"Недостаточные источники не маскируем":"Incomplete sources cannot score"}</small></div>
    </div>
    <div className="mr05-path">
      {[
        {id:"01",title:"REGISTER",desc:ru?"Часы базы":"DB clock"},
        {id:"02",title:"COLLECT",desc:ru?"Новые часовые записи":"Future hours"},
        {id:"03",title:"CHALLENGE",desc:ru?"12 отрицательных контролей":"12 phase controls"},
        {id:"04",title:"REVIEW",desc:ru?"Только исследование":"No trade authority"},
      ].map((s,i)=><div key={s.id}>
        <b>{s.id}</b><strong>{s.title}</strong><small>{s.desc}</small>
        {i===0&&report.registeredByDbClock&&<Check size={15}/>}
        {i===1&&report.capturedWindows>0&&<Check size={15}/>}
        {i===2&&evidence&&<Check size={15}/>}
      </div>)}
    </div>
    <div className="mr05-panels">
      <article className="mr05-chart">
        <div className="mr05-chart__head">
          <div><span>MR-05 / SERVER-CAPTURED WINDOWS</span>
            <h3>{ru?"Регистрируем только будущее":"Only future observations count"}</h3>
            <p>{ru?"Фактические почасовые совпадения состояния WAIT и среднее 12 фиксированных контрольных сдвигов. Пустые часы остаются пустыми."
              :"Actual hourly WAIT-state co-arrivals compared with the mean of 12 frozen circular control shifts. Empty or invalid hours remain empty."}</p>
          </div>
          <div className="mr05-pair" role="group" aria-label={ru?"Выбрать пару рынков":"Market pair"}>
            {pairNames.map(pair=><button key={pair} type="button" onClick={()=>setSelectedPair(pair)} aria-pressed={selectedPair===pair}>{pair.replace("-"," / ")}</button>)}
          </div>
        </div>
        {evidence?<div className="mr05-plot" role="img" aria-label={selectedPair+" prospective hour by hour observed/control overlaps"}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend} margin={{top:16,right:8,bottom:8,left:0}} barGap={4}>
              <CartesianGrid stroke="rgba(255,255,255,.07)" strokeDasharray="4 7" vertical={false}/>
              <XAxis dataKey="time" tick={{fill:"#abb7c5",fontSize:10}} axisLine={false} tickLine={false}/>
              <YAxis allowDecimals={false} tick={{fill:"#abb7c5",fontSize:10}} axisLine={false} tickLine={false} width={35}/>
              <ReferenceLine y={0} stroke="rgba(255,255,255,.3)"/>
              <Tooltip contentStyle={{background:"#12171e",border:"1px solid rgba(255,255,255,.25)",borderRadius:12,fontSize:11}}/>
              <Legend iconSize={9} wrapperStyle={{fontSize:10}}/>
              <Bar dataKey="observed" name="Observed" fill={pairColors[selectedPair]} radius={[5,5,0,0]} isAnimationActive={false}/>
              <Bar dataKey="control" name="Shifted mean" fill="#7d96a7" radius={[5,5,0,0]} isAnimationActive={false}/>
            </BarChart>
          </ResponsiveContainer>
        </div>:<div className="mr05-chart__empty" role="status"><Microscope size={27}/>
          <strong>{sourceStatus}</strong>
          <p>{ru?
            "График не заполнен заранее. До первого полного и сохранённого будущего часа никаких результатов, доходностей или научного подтверждения нет.":
            "No placeholder chart. Until a newly elapsed hour is actually stored with complete source data, there is no result, performance or scientific confirmation."}</p>
        </div>}
      </article>
      <aside className="mr05-audit">
        <div className="mr05-audit__top"><span>METHOD LOCK / DATABASE CLOCK</span><LockKeyhole size={18}/></div>
        <h3>{ru?"Почему это принципиально другое исследование":"Why this test is different"}</h3>
        <div className="mr05-audit__item"><span>HYPOTHESIS FAMILY</span><strong>3 PAIRS · FIXED BEFORE</strong></div>
        <div className="mr05-audit__item"><span>UTC WINDOW</span><strong>1H · 60 MINUTE BINS</strong></div>
        <div className="mr05-audit__item"><span>NEGATIVE CONTROLS</span><strong>12 FROZEN SHIFTS</strong></div>
        <div className="mr05-audit__item"><span>RETROACTIVE RESTATEMENT</span><strong className="mr05-audit__no">BLOCKED</strong></div>
        <div className="mr05-audit__item"><span>SOURCE AUTHENTICITY</span><strong className="mr05-audit__no">NOT SIGNED</strong></div>
        <div className="mr05-audit__item"><span>ALPHA CONFIRMATION</span><strong className="mr05-audit__no">NOT ESTABLISHED</strong></div>
        <div className="mr05-audit__warning"><ShieldAlert size={17}/>
          <span>{ru
            ?"Фиксация времени в базе подтверждает момент регистрации протокола и время снимка. Но исходные метки событий создаёт существующий обработчик VETO, а не независимая биржа. Корреляция трёх рынков и множественные проверки не превращаются в доказанный торговый сигнал."
            :"Database timing establishes protocol registration and snapshot capture, not independent exchange provenance. Event timestamps originate from VETO's existing worker. Shared market dependence, autocorrelation and multiplicity prevent trading-edge conclusions."}</span>
        </div>
      </aside>
    </div>
    <div className="mr05-ledger">
      <button type="button" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded}>
        <span><Database size={18}/> {ru?"Журнал неизменяемых результатов":"Append-only hourly evidence ledger"} <small>({report.capturedWindows})</small></span>
        <ArrowRight size={17} className={expanded?"mr05-ledger__arrow-open":""}/>
      </button>
      {expanded&&<div className="mr05-ledger__list">
        {latest===null?<p>{ru?"Ожидаем первого подтверждённого снимка.":"No server snapshots yet."}</p>:
        [...report.rows].reverse().slice(0,24).map(entry=><div key={entry.at}>
          <span>{utc(entry.at,ru)}</span>
          <strong>{entry.sourceStatus.replaceAll("_"," ")}</strong>
          <small>{Object.entries(entry.sourceRows).map(([k,v])=>k+":"+v).join(" / ")}</small>
          <small>{ru?"Зафиксировано":"Captured"}: {utc(entry.capturedAt,ru)}</small>
        </div>)}
      </div>}
    </div>
    {report.error&&<p className="mr05-error" role="alert"><ShieldAlert size={15}/>{report.error}</p>}
    <footer className="mr05-footer"><span><ShieldCheck size={16}/>{ru
      ?"Только наблюдения, без ордеров и передачи стратегий в Paper Trading. Никаких заявлений о доказанной прибыльности."
      :"Research only. No real or paper orders, no model promotion, no claims of statistically proven profitability."}</span>
      <Link to="/research-review">{ru?"Научная проверка":"Scientific review"}<ArrowRight size={15}/></Link>
    </footer>
  </section>;
}
