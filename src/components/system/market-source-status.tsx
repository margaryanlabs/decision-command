import {Link} from "@tanstack/react-router";
import {Activity,ArrowUpRight,Clock3,Database,ShieldAlert,ShieldCheck,WifiOff} from "lucide-react";
import {usePublicEvidence} from "@/data/intelligence/use-public-evidence";
import {useRuntimeHealth} from "@/data/intelligence/use-runtime-health";
import {useEvidenceClock} from "@/hooks/use-evidence-clock";
import {useI18n} from "@/lib/i18n";
import "./market-source-status.css";

const ASSETS=["BTC","ETH","SOL"] as const;
type StampRow={symbol:string;entered_at:string};
/** Read-only data provenance. Timestamp means a *state transition*, not
 * necessarily the last observed price tick or the worker heartbeat.
 */
export function classifySource(transport:string,enteredAt:unknown,now:number){
  if(transport==="CONNECTING"||now<=0)return "CONNECTING" as const;
  if(transport==="DEGRADED"||transport==="MISSING_ENV")return "UNREACHABLE" as const;
  if(transport==="EMPTY"||typeof enteredAt!=="string")return "MISSING" as const;
  const t=Date.parse(enteredAt);
  if(!Number.isFinite(t)||t>now+5_000)return "INVALID" as const;
  return now-t<=180_000?"RECENT" as const:"OLDER" as const;
}
function ago(at:string|undefined,now:number,ru:boolean){
  const t=at?Date.parse(at):NaN;
  if(!Number.isFinite(t)||now<=0)return "—";
  const m=Math.max(0,Math.floor((now-t)/60_000));
  if(m===0)return ru?"менее минуты назад":"less than a minute ago";
  if(m<60)return ru?`${m} мин назад`:`${m}m ago`;
  const h=Math.floor(m/60);
  return ru?`${h} ч ${m%60} мин назад`:`${h}h ${m%60}m ago`;
}
function Asset({symbol,now,ru}:{symbol:typeof ASSETS[number];now:number;ru:boolean}){
  const records=usePublicEvidence<StampRow>(
    "/veto_market_state_history?select=symbol,entered_at&symbol=eq."+symbol+"&order=entered_at.desc&limit=1",
    30_000,
  );
  const row=records.rows[0];
  const status=classifySource(records.transport,row?.entered_at,now);
  const label=status==="CONNECTING"?(ru?"Проверяем":"Checking"):
    status==="RECENT"?(ru?"Недавнее событие":"Recent event"):
    status==="OLDER"?(ru?"Нет новых переходов":"No recent transitions"):
    status==="MISSING"?(ru?"История пуста":"No history"):
    status==="INVALID"?(ru?"Неверное время":"Invalid timestamp"):
    ru?"Нет связи с журналом":"Journal unavailable";
  return <div className="vss-asset" data-state={status}>
    <div><strong>{symbol}</strong><small>{label}</small></div>
    <div className="vss-asset__right"><b>{ago(row?.entered_at,now,ru)}</b><i aria-hidden="true"/></div>
  </div>;
}
export function MarketSourceStatus({compact=false}:{compact?:boolean}){
  const {locale}=useI18n(),ru=locale==="ru";
  const now=useEvidenceClock();
  const runtime=useRuntimeHealth();
  return <section className={"vss"+(compact?" vss--compact":"")} aria-label={ru?"Состояние исследовательского потока данных":"Market evidence status"}>
    <header className="vss-head"><div className="vss-head__copy">
      <span className="vss-eyebrow"><Database size={16}/> VETO / DATA RELIABILITY</span>
      <h2>{ru?"Что происходит с данными?":"Where is the evidence?"}</h2>
      <p>{ru?"Последнее сохранённое изменение состояния рынка. Это не время последней цены и не доказательство непрерывной работы сборщика.":"Last stored market-state transition — not last price tick or proof of continuous upstream collection."}</p>
    </div>
    <div className="vss-health" data-state={runtime.effective}><span>{runtime.effective==="LIVE"?<ShieldCheck size={16}/>:<ShieldAlert size={16}/>}
      {ru?"Контроль фонового процесса":"Worker heartbeat"}</span><strong>{runtime.effective==="LIVE"?(ru?"Сигнал поступает":"Heartbeat present"):runtime.effective==="OFFLINE"?(ru?"Нет свежего сигнала":"Heartbeat not fresh"):(ru?"Состояние не подтверждено":"State not verified")}</strong></div>
    </header>
    <div className="vss-grid">{ASSETS.map(symbol=><Asset key={symbol} symbol={symbol} now={now} ru={ru}/>)}</div>
    <footer><div><WifiOff size={15}/><span>{ru?"Если время старое, графики исследований могут быть пустыми: VETO не дорисовывает отсутствующие события. Само отсутствие переходов ещё не доказывает, что ценовой поток остановился.":"Older timestamps can produce empty research charts. No fake events are interpolated, and missing transitions alone do not prove the price feed stopped."}</span></div><Link to="/research-health">{ru?"Проверка источников":"Inspect evidence health"}<ArrowUpRight size={15}/></Link></footer>
  </section>;
}
