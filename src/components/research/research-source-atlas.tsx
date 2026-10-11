import {Link} from "@tanstack/react-router";
import {Activity,ArrowUpRight,BarChart3,Database,ShieldCheck,ShieldAlert} from "lucide-react";
import {Bar,BarChart,CartesianGrid,Cell,Legend,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {usePublicEvidence} from "@/data/intelligence/use-public-evidence";
import {MR05_ID,MR05_ASSETS,projectMr05,buildMr05ChartTimeline,type Mr05Protocol,type Mr05Hour} from "@/domain/research-mr05-prospective";
import {useI18n} from "@/lib/i18n";
import "./research-source-atlas.css";

/** Client-only evidence from exactly the same source-validated DB hourly ledger.
 * Never substitute zeros for missing windows or claim exchange provenance.
 */
export function ResearchSourceAtlas(){
  const {locale}=useI18n(),ru=locale==="ru";
  const protocol=usePublicEvidence<Mr05Protocol>(
    "/veto_research_mr05_protocol?select=protocol_id,registered_at,first_window_start,source_class,preregistration_class,frozen_controls,independently_replicated,statistically_validated,trading_enabled&protocol_id=eq."+MR05_ID+"&limit=1",60_000);
  const hours=usePublicEvidence<Mr05Hour>(
    "/veto_research_mr05_hourly?select=protocol_id,window_start,window_end,captured_at,source_status,observed_sources,source_signed,statistically_validated,trading_enabled&order=window_start.desc&limit=48",60_000);
  const transport=protocol.transport==="CONNECTING"||hours.transport==="CONNECTING"?"CONNECTING":
    protocol.transport!=="LIVE"?protocol.transport:hours.transport==="EMPTY"?"LIVE":hours.transport;
  const report=projectMr05(protocol.rows[0]??null,hours.rows,transport);
  const timeline=buildMr05ChartTimeline(report,"BTC-ETH");
  const byAt=new Map(report.rows.map(r=>[r.at,r]));
  const data=timeline.map(slot=>{
    const saved=byAt.get(slot.at);
    return{
      at:slot.at,
      label:new Date(slot.at).toLocaleString(ru?"ru-RU":"en-US",{
        timeZone:"UTC",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",
      }),
      complete:slot.sourceStatus==="OBSERVED_UNATTESTED"?1:null,
      incomplete:slot.sourceStatus==="SOURCE_INCOMPLETE"?1:null,
      missing:slot.sourceStatus==="MISSING_CAPTURE"?1:null,
      BTC:saved?.sourceRows.BTC??null,
      ETH:saved?.sourceRows.ETH??null,
      SOL:saved?.sourceRows.SOL??null,
      sourceStatus:slot.sourceStatus,
    };
  });
  const complete=report.completeWindows;
  const missing=timeline.filter(x=>x.sourceStatus==="MISSING_CAPTURE").length;
  const restricted=report.capturedWindows-complete;
  const chartReady=data.length>0&&report.stage!=="UNTRUSTED";
  const noData=report.stage==="CONNECTING"?(ru?"Подключаем научные источники…":"Connecting to evidence sources…"):
    report.stage==="UNTRUSTED"?(ru?"Источники требуют проверки":"Source data could not be verified"):
      ru?"Нет сохранённых часовых наблюдений":"No captured hourly observations yet";
  return <section className="vra" aria-label={ru?"Атлас реальных исследовательских данных":"Research evidence atlas"}>
    <header className="vra-head">
      <div><div className="vra-tag"><Activity size={17}/> VETO / RESEARCH MISSION CONTROL / EVIDENCE ATLAS</div>
        <h2>{ru?"Не только результат.":"Not just results."}<br/><em>{ru?"Полнота доказательств.":"Show the evidence gaps."}</em></h2>
        <p>{ru
          ?"Два графика реальных почасовых записей MR-05: где успешно сохранены данные трёх рынков, а где источник неполный либо сбор пропущен. Отдельно показываем количество записанных переходов BTC, ETH и SOL."
          :"Two live charts from the MR-05 server evidence ledger: which hourly market observations were complete, restricted or missed, and the actual number of recorded state changes per asset."}</p>
      </div>
      <Link to="/research-prospective">{ru?"Исследовать каждый час":"Inspect hourly evidence"}<ArrowUpRight size={16}/></Link>
    </header>
    <div className="vra-stats">
      <div><span>CAPTURED</span><strong>{report.capturedWindows}</strong><small>{ru?"почасовых снимков":"server snapshots"}</small></div>
      <div><span>SOURCE-COMPLETE</span><strong>{complete}</strong><small>{ru?"часов с полными источниками":"quality-cleared hours"}</small></div>
      <div><span>RESTRICTED</span><strong>{restricted}</strong><small>{ru?"ограниченные записи":"restricted evidence"}</small></div>
      <div><span>MISSING</span><strong>{missing}</strong><small>{ru?"видимые пробелы между снимками":"gaps between captured hours"}</small></div>
    </div>
    {chartReady?<div className="vra-charts">
      <article className="vra-panel">
        <div className="vra-panel__title"><BarChart3 size={17}/><strong>{ru?"Непрерывность часовых наблюдений":"Hourly capture integrity"}</strong></div>
        <p>{ru?"Один столбец — завершённый час. Пропущенный запуск показан отдельно, без нулевых рыночных значений.":"Each bar is one completed UTC hour; missed captures are separate categories, not zero-valued market events."}</p>
        <div className="vra-panel__chart" role="img" aria-label="MR05 hour by hour source capture status">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{top:12,right:10,bottom:10,left:0}} barCategoryGap="21%">
              <CartesianGrid stroke="rgba(255,255,255,.08)" strokeDasharray="4 7" vertical={false}/>
              <XAxis dataKey="label" axisLine={false} tickLine={false} minTickGap={26} tick={{fill:"#bac7d3",fontSize:11}}/>
              <YAxis hide domain={[0,1]}/>
              <Tooltip contentStyle={{background:"#121921",border:"1px solid rgba(255,255,255,.2)",borderRadius:12,fontSize:12}}/>
              <Legend iconSize={10} wrapperStyle={{fontSize:12,lineHeight:"1.6"}}/>
              <Bar dataKey="complete" name={ru?"Полные":"Complete"} fill="#a4daba" stackId="quality" isAnimationActive={false}/>
              <Bar dataKey="incomplete" name={ru?"Ограниченные":"Restricted"} fill="#f0be82" stackId="quality" isAnimationActive={false}/>
              <Bar dataKey="missing" name={ru?"Пропущенные":"Missing"} fill="#647182" stackId="quality" isAnimationActive={false}/>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </article>
      <article className="vra-panel">
        <div className="vra-panel__title"><Database size={17}/><strong>{ru?"Фактическая интенсивность источников":"Recorded market-state activity"}</strong></div>
        <p>{ru?"Количество зафиксированных переходов состояния за каждый сохранённый час. Между снимками не рисуем отсутствующие данные.":"Actual stored market-state rows per recorded UTC hour. No interpolation across uncaptured hours."}</p>
        <div className="vra-panel__chart" role="img" aria-label="Real hourly market state rows by Bitcoin Ethereum and Solana">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{top:12,right:10,bottom:10,left:0}}>
              <CartesianGrid vertical={false} stroke="rgba(255,255,255,.08)" strokeDasharray="4 7"/>
              <XAxis dataKey="label" axisLine={false} tickLine={false} minTickGap={26} tick={{fill:"#bac7d3",fontSize:11}}/>
              <YAxis allowDecimals={false} tick={{fill:"#bac7d3",fontSize:11}} axisLine={false} tickLine={false} width={40}/>
              <Tooltip contentStyle={{background:"#121921",border:"1px solid rgba(255,255,255,.2)",borderRadius:12,fontSize:12}}/>
              <Legend iconSize={10} wrapperStyle={{fontSize:12}}/>
              <Line type="linear" dataKey="BTC" stroke="#ff9984" strokeWidth={2} dot={{r:2}} connectNulls={false} isAnimationActive={false}/>
              <Line type="linear" dataKey="ETH" stroke="#b4c8dc" strokeWidth={2} dot={{r:2}} connectNulls={false} isAnimationActive={false}/>
              <Line type="linear" dataKey="SOL" stroke="#a1d5b5" strokeWidth={2} dot={{r:2}} connectNulls={false} isAnimationActive={false}/>
            </LineChart>
          </ResponsiveContainer>
        </div>
      </article>
    </div>:<div className="vra-empty" role="status"><ShieldAlert size={22}/><span>{noData}</span></div>}
    <footer><ShieldCheck size={17}/><p>{ru
      ?"Это журнал внутренних сигналов VETO с отметками серверного времени, не криптографически подтверждённые биржевые котировки. Процент успешности исследования и торговая доходность здесь не рассчитываются."
      :"This is VETO's server-timed internal state journal, not independently signed venue market data. No estimated profits, trading edge or research success percentage is implied."}</p></footer>
  </section>;
}
