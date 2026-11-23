/**
 * HELIX V244 / Account execution evidence — deliberate reconciliation.
 * One verified Binance Futures account/instrument at a time. Owner-wide
 * managed order ledger stays separate; no trade order is placed here.
 */
import {useEffect,useRef,useState} from "react";
import {ArrowUpRight,Clock3,RefreshCw,Shield,Wallet} from "lucide-react";
import {Link} from "@tanstack/react-router";
import {
  helixEvidenceAge,parseHelixAccountEvidence,
  type HelixAccountEvidence,
} from "@/domain/veto-helix-evidence-v244";
import "./veto-helix-evidence-v244.css";

type Market="spot"|"futures";
type State="idle"|"loading"|"ready"|"error";
type Props={
  ru:boolean;accountId:string;venue:string;accountStatus:string;
  market:Market;base:string;
  load:(signal:AbortSignal)=>Promise<unknown>;
};
const format=(value:string)=>value==="0"?"0":value;
const when=(timestamp:number,ru:boolean)=>new Date(timestamp).toLocaleString(
  ru?"ru-RU":"en-GB",{
    timeZone:"UTC",day:"2-digit",month:"short",year:"numeric",
    hour:"2-digit",minute:"2-digit",second:"2-digit",
  })+" UTC";

export function VetoHelixExecutionEvidence({
  ru,accountId,venue,accountStatus,market,base,load,
}:Props){
  const [phase,setPhase]=useState<State>("idle");
  const [snapshot,setSnapshot]=useState<HelixAccountEvidence|null>(null);
  const [clock,setClock]=useState(()=>Date.now());
  const pending=useRef<AbortController|null>(null);
  const supported=venue==="binance"&&market==="futures"&&
    ["BTC","ETH","SOL"].includes(base)&&accountStatus!=="REVOKED";

  useEffect(()=>{
    const ticker=window.setInterval(()=>setClock(Date.now()),15_000);
    return ()=>window.clearInterval(ticker);
  },[]);
  useEffect(()=>()=>{
    pending.current?.abort();
  },[accountId,venue,accountStatus,market,base]);
  async function refresh(){
    if(!supported||phase==="loading")return;
    pending.current?.abort();
    const abort=new AbortController();
    pending.current=abort;
    setPhase("loading");
    setSnapshot(null);
    try{
      const payload=await load(abort.signal);
      if(abort.signal.aborted)return;
      const verified=parseHelixAccountEvidence(payload,base+"USDT");
      if(!verified)throw Error("UNVERIFIED_ACCOUNT_EVIDENCE");
      setSnapshot(verified);
      setClock(Date.now());
      setPhase("ready");
    }catch{
      if(!abort.signal.aborted){
        setSnapshot(null);
        setPhase("error");
      }
    }
  }
  const age=phase==="ready"?helixEvidenceAge(snapshot,clock):"unavailable";
  return <section className="vhx-evidence" data-helix-execution-evidence
    data-evidence-state={phase} aria-labelledby="vhx-evidence-title">
    <header className="vhx-evidence-head">
      <div>
        <span className="vhx-eyebrow">HELIX / EXECUTION EVIDENCE</span>
        <h3 id="vhx-evidence-title">{ru?"Сверка биржевого счёта":"Account execution evidence"}</h3>
        <p>{ru
          ?"Реальные позиции, условные ордера и funding выбранного инструмента. Данные считываются с биржи по запросу."
          :"Exchange-reported positions, conditional orders and funding for the selected instrument, on demand."}</p>
      </div>
      <button type="button" className="vhx-evidence-refresh"
        disabled={!supported||phase==="loading"} onClick={()=>void refresh()}>
        <RefreshCw size={15} aria-hidden="true"/>
        {phase==="loading"?(ru?"Сверяем…":"Reconciling…"):(ru?"Сверить счёт":"Verify account")}
      </button>
    </header>
    <div className="vhx-evidence-scope">
      <div><small>{ru?"Счёт":"Account"}</small>
        <strong>{venue.toUpperCase()} · {accountId.slice(0,8)}</strong></div>
      <div><small>{ru?"Рынок":"Market"}</small>
        <strong>{market==="futures"?"Futures":"Spot"}</strong></div>
      <div><small>{ru?"Инструмент":"Instrument"}</small>
        <strong>{base}{market==="futures"?"USDT":""}</strong></div>
      <div><small>{ru?"Источник":"Source"}</small>
        <strong>{supported?"Binance Futures API":ru?"Нет источника сверки":"Not yet available"}</strong></div>
    </div>
    {!supported&&<div className="vhx-evidence-note" role="status">
      <Wallet size={17} aria-hidden="true"/>
      <p>{market==="spot"?
        (ru?"Для Spot позиции и ордера доступны через Exchange Hub. Здесь нет подтверждённого API-снимка Spot-баланса."
           :"Review Spot positions and orders through Exchange Hub. This view does not have a verified Spot balance snapshot."):
        (ru?"Прямая сверка позиций для этой биржи или инструмента пока не подключена. Данные другого провайдера не подставляются."
           :"Direct position reconciliation is not available for this venue or instrument. No other provider's data is substituted.")}</p>
    </div>}
    {supported&&phase==="idle"&&<div className="vhx-evidence-note" role="status">
      <Clock3 size={17} aria-hidden="true"/>
      <p>{ru?"Нажмите «Сверить счёт», чтобы получить свежий снимок с биржи. Ранее полученные значения не показываются как текущие."
         :"Verify this account to fetch a current exchange snapshot. Previous observations are not represented as live prices."}</p>
    </div>}
    {supported&&phase==="loading"&&<div className="vhx-evidence-note" role="status">
      <Clock3 size={17} aria-hidden="true"/>
      <p>{ru?"Получаем позиции и funding выбранного счёта…"
        :"Retrieving the selected account's positions and funding…"}</p>
    </div>}
    {supported&&phase==="error"&&<div className="vhx-evidence-note" role="alert">
      <Shield size={17} aria-hidden="true"/>
      <p>{ru?"Биржа не подтвердила снимок. Позиции и результаты не определены. Проверьте подключение или попробуйте снова."
        :"The exchange snapshot could not be verified. Positions and results are unknown. Check your connection or retry."}</p>
    </div>}
    {supported&&phase==="ready"&&snapshot&&<>
      <div className="vhx-evidence-receipt" role="status" data-freshness={age}>
        <span><Clock3 size={14} aria-hidden="true"/>
          {age==="stale"?(ru?"Снимок устарел":"Snapshot is old"):
            (ru?"Снимок получен":"Exchange snapshot received")}</span>
        <time dateTime={new Date(snapshot.observedAt).toISOString()}>
          {when(snapshot.observedAt,ru)}
        </time>
      </div>
      {snapshot.positions.length===0?
        <div className="vhx-evidence-note">
          <Shield size={17} aria-hidden="true"/>
          <p>{ru?"По выбранному инструменту открытых позиций не найдено в полученном снимке."
              :"No open position for this instrument was returned in this account snapshot."}</p>
        </div>:
        <div className="vhx-evidence-positions">
          {snapshot.positions.map((position,i)=><article key={position.side+":"+i} className="vhx-evidence-position">
            <div className="vhx-evidence-position-head">
              <span>{ru?"Биржевая позиция":"Exchange position"}</span>
              <strong>{position.side}</strong>
            </div>
            <div className="vhx-evidence-metrics">
              <div><small>{ru?"Размер":"Quantity"}</small><strong>{format(position.quantity)}</strong></div>
              <div><small>{ru?"Цена входа":"Entry"}</small><strong>{position.entry}</strong></div>
              <div><small>{ru?"Mark Price":"Mark price"}</small><strong>{position.mark}</strong></div>
              <div><small>{ru?"Нереализованный PnL":"Unrealized PnL"}</small><strong>{position.unrealized} USDT</strong></div>
            </div>
          </article>)}
        </div>}
      <div className="vhx-evidence-details">
        <details>
          <summary>{ru?"Условные ордера":"Conditional orders"}
            <span>{snapshot.conditional===null?"—":snapshot.conditional.length}</span></summary>
          {snapshot.conditional===null?
            <p>{ru?"Источник условных ордеров не подтвердил данные.":"Conditional-order data was unavailable."}</p>:
            snapshot.conditional.length===0?
              <p>{ru?"Условных ордеров нет в этом снимке.":"No conditional orders in this snapshot."}</p>:
              <div className="vhx-evidence-orders">{snapshot.conditional.slice(0,25).map(order=>
                <div key={order.id}><span>{order.type} · {order.side}</span>
                  <strong>{order.trigger}</strong></div>)}
                {snapshot.conditional.length>25&&<p>{ru?"Показаны первые 25 записей.":"Showing the first 25 entries."}</p>}
              </div>}
        </details>
        <details>
          <summary>{ru?"Funding за 24 часа":"Funding · 24 hours"}
            <span>{snapshot.funding===null?"—":snapshot.funding.entries}</span></summary>
          {snapshot.funding===null?
            <p>{ru?"Funding не подтверждён биржей. Это неизвестное значение, а не ноль."
              :"Funding could not be verified. This is unknown, not zero."}</p>:
            snapshot.funding.entries===0?
              <p>{ru?"В подтверждённом снимке начислений нет.":"No funding entries in the verified snapshot."}</p>:
              <div className="vhx-evidence-orders">
                {Object.entries(snapshot.funding.amounts).map(([asset,value])=>
                  <div key={asset}><span>{asset}</span><strong>{value}</strong></div>)}
              </div>}
        </details>
      </div>
      <p className="vhx-evidence-disclosure">{ru
        ?"Funding относится к счёту и инструменту за выбранный период, не к прибыли HELIX. Нереализованный PnL не включает будущие комиссии и funding. Нельзя суммировать эти цифры в подтверждённую доходность стратегии."
        :"Funding covers the account and instrument, not HELIX bot performance. Unrealized PnL excludes future fees and funding. These observations do not establish net strategy returns."}</p>
    </>}
    <footer>
      <span><Shield size={14} aria-hidden="true"/>
        {ru?"Сверка биржевых данных. Управление торговлей — в HELIX.":"Exchange reconciliation. Trade controls remain in HELIX."}</span>
      <nav>
        <Link to="/helix-private" search={{view:"positions",mode:"live"}}>
          {ru?"История ордеров":"Order history"} <ArrowUpRight size={14} aria-hidden="true"/></Link>
        <Link to="/helix-private" search={{view:"exchanges",mode:"live"}}>
          Exchange Hub <ArrowUpRight size={14} aria-hidden="true"/></Link>
      </nav>
    </footer>
  </section>;
}
