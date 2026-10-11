import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight, CalendarClock, Check, Clock3, Database, LockKeyhole, Microscope,
  ShieldAlert, ShieldCheck, Workflow,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import { buildMr05ChartTimeline, projectMr05, MR05_ASSETS, type Mr05Hour, type Mr05Protocol, MR05_ID } from "@/domain/research-mr05-prospective";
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
  const [selectedAt,setSelectedAt]=useState<number|null>(null);
  const [expanded,setExpanded]=useState(false);
  const timeline=buildMr05ChartTimeline(report,selectedPair);
  const graphData=timeline.map(r=>({
    ...r,
    time:new Date(r.at).toLocaleString(ru?"ru-RU":"en-US",{
      timeZone:"UTC",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",
    }),
  }));
  const missingWindows=timeline.filter(r=>r.sourceStatus==="MISSING_CAPTURE").length;
  const incompleteWindows=timeline.filter(r=>r.sourceStatus==="SOURCE_INCOMPLETE").length;
  const latest=report.rows.at(-1)??null;
  const chosen=report.rows.find(r=>r.at===selectedAt)??latest;
  const sourceStatus=report.stage==="CONNECTING"?(ru?"Проверяем регистрацию…":"Checking registration…"):
    report.stage==="NOT_REGISTERED"?(ru?"Регистрация отсутствует":"Protocol not registered"):
    report.stage==="UNTRUSTED"?(ru?"Данные недостоверны":"Evidence unavailable"):
    report.stage==="AWAITING_FIRST_FUTURE_HOUR"?(ru?"Ожидаем первого будущего часа":"Awaiting first future hour"):
    report.stage==="SOURCE_QUALITY_HOLD"?(ru?"Проверка качества данных":"Source quality hold"):
    ru?"Накопление наблюдений":"Prospective observations";
  const evidence=report.completeWindows>0;
  if(compact)return <section className="mr05 mr05--teaser" aria-label={ru?"MR-05: перспектива исследований":"MR-05 prospective research preview"}>
    <div className="mr05--teaser__intro">
      <div className="mr05-eyebrow"><CalendarClock size={16}/> FINANCIAL FRONTIER / MR-05 · PROSPECTIVE</div>
      <h2>{ru?"Результат начинается после регистрации.":"Evidence begins after registration."}</h2>
      <p>{ru
        ?"Новые часы фиксируются сервером. Уже сохранённые наблюдения показываем отдельно от незапущенных и неполных; старые данные не выдаются за независимое подтверждение."
        :"The server records newly elapsed hours. Completed, restricted and missing captures remain distinct; old history never counts as independent confirmation."}</p>
    </div>
    <div className="mr05--teaser__status">
      <div><strong>{report.capturedWindows}</strong><span>{ru?"сохранённых часов":"stored hours"}</span></div>
      <div><strong>{report.completeWindows}</strong><span>{ru?"часов с полными источниками":"source-complete hours"}</span></div>
      <small>{sourceStatus}</small>
    </div>
    <Link to="/research-prospective" className="mr05--teaser__link">{ru?"Полные графики MR-05":"Explore MR-05 charts"}<ArrowRight size={16}/></Link>
  </section>;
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
            <BarChart data={graphData} margin={{top:16,right:8,bottom:8,left:0}} barGap={4}>
              <CartesianGrid stroke="rgba(255,255,255,.07)" strokeDasharray="4 7" vertical={false}/>
              <XAxis dataKey="time" tick={{fill:"#b9c6d1",fontSize:11}} axisLine={false} tickLine={false} minTickGap={14}/>
              <YAxis allowDecimals={false} tick={{fill:"#b9c6d1",fontSize:11}} axisLine={false} tickLine={false} width={40}/>
              <ReferenceLine y={0} stroke="rgba(255,255,255,.3)"/>
              <Tooltip contentStyle={{background:"#12171e",border:"1px solid rgba(255,255,255,.25)",borderRadius:12,fontSize:11}}/>
              <Legend iconSize={9} wrapperStyle={{fontSize:10}}/>
              <Bar dataKey="observed" name="Observed" fill="#ff9e89" radius={[5,5,0,0]} isAnimationActive={false}/>
              <Bar dataKey="control" name="Shifted mean" fill="#a5b8c8" radius={[5,5,0,0]} isAnimationActive={false}/>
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
    <section className="mr05-evidence" aria-label={ru?"Часовая непрерывность и журнал событий":"Hourly continuity and event raster"}>
      <header className="mr05-evidence__head">
        <div><span>MR-05 / EVIDENCE CONTINUITY</span>
          <h3>{ru?"Где данные настоящие, а где их нет":"Where evidence exists — and where it doesn't"}</h3>
          <p>{ru
            ?"Каждая клетка — один завершённый час по UTC. Пропущенные запуски не превращаются в нулевые значения. Жёлтый — сохранённый час с ограничениями качества."
            :"Each cell is a completed UTC hour. Failed or missed captures remain unknown, never converted into zero. Amber marks captured but restricted evidence."}</p>
        </div>
        <div className="mr05-evidence__totals">
          <span><i data-state="OBSERVED_UNATTESTED"/> {report.completeWindows} {ru?"полных":"complete"}</span>
          <span><i data-state="SOURCE_INCOMPLETE"/> {incompleteWindows} {ru?"ограниченных":"limited"}</span>
          <span><i data-state="MISSING_CAPTURE"/> {missingWindows} {ru?"пропущено":"missing"}</span>
        </div>
      </header>
      {timeline.length>0?<div className="mr05-evidence__hours" role="group" aria-label={ru?"Выбор сохранённого часа для просмотра":"Select a captured hour for examination"}>
        {timeline.map(cell=><button key={cell.at} type="button" disabled={cell.sourceStatus==="MISSING_CAPTURE"}
          className="mr05-evidence__hour" data-state={cell.sourceStatus}
          aria-pressed={chosen?.at===cell.at}
          title={utc(cell.at,ru)+" · "+cell.sourceStatus}
          onClick={()=>setSelectedAt(cell.at)}>
          <span className="sr-only">{utc(cell.at,ru)} {cell.sourceStatus}</span>
        </button>)}
      </div>:<div className="mr05-evidence__missing">{ru?"Пока нет сохранённых почасовых наблюдений.":"No stored hourly snapshots yet."}</div>}
      {chosen&&<div className="mr05-evidence__selected">
        <div className="mr05-evidence__selected-head">
          <div><span>RECORDED UTC HOUR</span><strong>{utc(chosen.at,ru)}</strong></div>
          <span data-state={chosen.sourceStatus}>{chosen.sourceStatus.replaceAll("_"," ")}</span>
        </div>
        {MR05_ASSETS.map(symbol=><div className="mr05-evidence__asset" key={symbol}>
          <div className="mr05-evidence__asset-head">
            <b>{symbol}</b>
            <span>{chosen.sourceRows[symbol]} {ru?"событий":"state rows"} · {chosen.waitMinutes[symbol]} WAIT</span>
            <span data-quality={chosen.sourceQuality[symbol]}>{chosen.sourceQuality[symbol].replaceAll("_"," ")}</span>
          </div>
          <div className="mr05-evidence__minute-bins" role="img" aria-label={symbol+" stored WAIT entry minutes, "+chosen.sourceQuality[symbol]}>
            {chosen.sourceCells[symbol].map((bit,i)=><span key={i}
              data-observed={bit===1} title={String(i).padStart(2,"0")+"m: "+(bit===1?"recorded WAIT arrival":"no WAIT arrival recorded")}/>)}
          </div>
        </div>)}
        <p className="mr05-evidence__fineprint">{ru
          ?"Минутная сетка — сохранённые сервером записи, а не непрерывная котировка. Для ограниченных источников отсутствие события не является доказательством полного охвата."
          :"Minute cells are DB-captured journal entries, not continuous exchange prices. For restricted source hours, empty cells do not certify complete coverage."}</p>
      </div>}
    </section>
    <section className="mr05-density" aria-label={ru?"График реальной плотности переходов WAIT":"Recorded WAIT-entry intensity chart"}>
      <div className="mr05-density__head"><span>MR-05 / SOURCE OBSERVATION DENSITY</span>
        <h3>{ru?"Интенсивность событий WAIT":"Recorded WAIT-entry intensity"}</h3>
        <p>{ru
          ?"За час: число минут хотя бы с одним событием WAIT. График строится только для полных сохранённых часов. Пробелы разрывают линии."
          :"Minutes per hour with a recorded WAIT arrival. Only complete saved hours are plotted; unknown or restricted hours break the lines."}</p>
      </div>
      {report.completeWindows>0?<div className="mr05-density__chart" role="img" aria-label="Time series of valid BTC ETH SOL per-hour WAIT arrival minutes without gap interpolation">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={graphData} margin={{top:12,right:14,bottom:5,left:0}}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,.08)" strokeDasharray="4 7"/>
            <XAxis dataKey="time" tick={{fill:"#b9c6d1",fontSize:11}} axisLine={false} tickLine={false} minTickGap={14}/>
            <YAxis allowDecimals={false} domain={[0,60]} tick={{fill:"#b9c6d1",fontSize:11}} axisLine={false} tickLine={false} width={37}/>
            <Tooltip contentStyle={{background:"#121820",border:"1px solid rgba(255,255,255,.22)",borderRadius:12,fontSize:12}}/>
            <Legend iconSize={10} wrapperStyle={{fontSize:12}}/>
            <Line type="linear" dataKey="waitBTC" name="BTC" stroke="#ff9b86" strokeWidth={2.3} dot={{r:3}} activeDot={{r:5}} connectNulls={false} isAnimationActive={false}/>
            <Line type="linear" dataKey="waitETH" name="ETH" stroke="#c2ccd9" strokeWidth={2.3} dot={{r:3}} activeDot={{r:5}} connectNulls={false} isAnimationActive={false}/>
            <Line type="linear" dataKey="waitSOL" name="SOL" stroke="#a4d9b8" strokeWidth={2.3} dot={{r:3}} activeDot={{r:5}} connectNulls={false} isAnimationActive={false}/>
          </LineChart>
        </ResponsiveContainer>
      </div>:<div className="mr05-density__empty">{ru?"Пока нет часов с полной подтверждённой выборкой.":"No source-complete captured hours yet."}</div>}
    </section>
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
