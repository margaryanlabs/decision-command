/** HELIX Design: read-only portfolio surface. Reuses V244 evidence and existing
 * owner-scoped GET endpoints; no balance estimate or trading authority. */
import {useEffect,useState} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {VetoHelixExecutionEvidence} from "./veto-helix-execution-evidence-v244";

type Account={id:string;venue:string;mode:string;status:string};
type Identity={owner:string;token:string};
type Phase="checking"|"visitor"|"unavailable"|"ready";
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
function isAccount(x:unknown):x is Account {
  return record(x)&&typeof x["id"]==="string"&&x["id"].length>0&&typeof x["venue"]==="string"&&
    typeof x["mode"]==="string"&&typeof x["status"]==="string";
}
async function read(identity:Identity,query:string,signal:AbortSignal):Promise<Record<string,unknown>>{
  const client=vetoChartsSupabase();
  if(!client)throw Error("UNAVAILABLE");
  const before=await client.auth.getSession();
  if(signal.aborted||before.error||before.data.session?.user.id!==identity.owner||
    before.data.session?.access_token!==identity.token)throw Error("SESSION_CHANGED");
  const response=await fetch("/api/charts-live"+query,{method:"GET",credentials:"same-origin",cache:"no-store",
    headers:{Authorization:"Bearer "+identity.token},signal});
  const payload:unknown=await response.json();
  const after=await client.auth.getSession();
  if(signal.aborted||after.error||after.data.session?.user.id!==identity.owner||
    after.data.session?.access_token!==identity.token||!response.ok||!record(payload)||payload["ok"]!==true)
    throw Error("UNAVAILABLE");
  return payload;
}
function useHelixReadIdentity(){
  const [identity,setIdentity]=useState<Identity|null>(null);
  const [phase,setPhase]=useState<Phase>("checking");
  const [generation,setGeneration]=useState(0);
  useEffect(()=>{
    const client=vetoChartsSupabase();
    if(!client){setPhase("unavailable");return;}
    let alive=true,eventSeen=false;
    const receive=(session:{user:{id:string};access_token:string}|null)=>{
      if(!alive)return;
      const owner=session?.user.id,token=session?.access_token;
      setIdentity(owner&&token?{owner,token}:null);
      setPhase(owner&&token?"ready":"visitor");
      setGeneration(n=>n+1);
    };
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{eventSeen=true;receive(session);});
    void client.auth.getSession().then(({data,error})=>{
      if(!alive||eventSeen)return;
      if(error){setIdentity(null);setPhase("unavailable");return;}
      receive(data.session);
    }).catch(()=>{if(alive&&!eventSeen){setIdentity(null);setPhase("unavailable");}});
    return()=>{alive=false;subscription.unsubscribe();};
  },[]);
  return {identity,phase,generation};
}
export function VetoHelixPortfolio({ru}:{ru:boolean}){
  const {identity,phase,generation}=useHelixReadIdentity();
  return <section className="vh-master-portfolio vi-panel" data-helix-portfolio aria-label={ru?"Портфель Live":"Live portfolio"}>
    <header><span className="vhx-eyebrow">HELIX / PORTFOLIO EVIDENCE</span>
      <h3>{ru?"Портфель и биржевые позиции":"Portfolio & exchange positions"}</h3>
      <p>{ru?"Снимок конкретного счёта и инструмента. Журнал ордеров ниже относится ко всем вашим Futures-счетам HELIX.":"Account- and instrument-specific snapshot. The order ledger below covers your HELIX Futures accounts."}</p>
    </header>
    <div className="vh-master-portfolio-metrics" aria-label={ru?"Неподтверждённые агрегаты":"Unverified aggregates"}>
      {(ru?["Капитал","Свободный баланс","Общая экспозиция","Чистый P&L"]:["Equity","Available balance","Total exposure","Net P&L"]).map(label=>
        <div key={label}><small>{label}</small><strong>—</strong><span>{ru?"Нет подтверждённого агрегата":"No verified aggregate"}</span></div>)}
    </div>
    {phase==="checking"?<p role="status">{ru?"Проверяем сессию…":"Checking session…"}</p>:
      phase==="visitor"?<p>{ru?"Войдите для просмотра своих счетов.":"Sign in to view your accounts."}</p>:
      phase==="unavailable"?<p role="alert">{ru?"Сессия недоступна.":"Session unavailable."}</p>:
      identity?<AccountPortfolio key={generation} identity={identity} ru={ru}/>:null}
    <a className="vhx-secondary" href="/helix-private?view=exchanges&mode=live">{ru?"Открыть Exchange Command":"Open Exchange Command"}</a>
  </section>;
}
function AccountPortfolio({identity,ru}:{identity:Identity;ru:boolean}){
  const [accounts,setAccounts]=useState<Account[]|null>(null);
  const [error,setError]=useState(false);
  const [revision,setRevision]=useState(0);
  const [accountId,setAccount]=useState("");
  const [base,setBase]=useState("BTC");
  useEffect(()=>{
    const pending=new AbortController();
    setAccounts(null);setError(false);
    void read(identity,"",pending.signal).then(payload=>{
      const raw=payload["accounts"];
      if(!Array.isArray(raw)||!raw.every(isAccount))throw Error("ACCOUNTS_UNAVAILABLE");
      const list=raw.filter(a=>a.mode==="live"&&a.status!=="REVOKED");
      if(pending.signal.aborted)return;
      setAccounts(list);setAccount(old=>list.some(a=>a.id===old)?old:list[0]?.id??"");
    }).catch(()=>{if(!pending.signal.aborted)setError(true);});
    return()=>pending.abort();
  },[identity,revision]);
  const account=accounts?.find(a=>a.id===accountId);
  return <>
    <button className="vi-action" type="button" onClick={()=>{setAccounts(null);setError(false);setRevision(n=>n+1);}}>{ru?"Обновить счета":"Refresh accounts"}</button>
    {error?<p role="alert">{ru?"Список счетов не подтверждён.":"Account listing could not be verified."}</p>:
      accounts===null?<p role="status">{ru?"Загрузка счетов…":"Loading accounts…"}</p>:
      accounts.length===0?<p>{ru?"В ответе нет зарегистрированных Mainnet-счетов.":"No registered Mainnet accounts were returned."}</p>:
      <div className="vh-master-portfolio-select">
        <label>{ru?"Биржа и счёт":"Exchange account"}<select value={accountId} onChange={e=>setAccount(e.currentTarget.value)}>
          {accounts.map(a=><option key={a.id} value={a.id}>{a.venue.toUpperCase()} · {a.status} · {a.id.slice(0,8)}</option>)}
        </select></label>
        <label>{ru?"Инструмент Futures":"Futures instrument"}<select value={base} onChange={e=>setBase(e.currentTarget.value)}>
          {["BTC","ETH","SOL"].map(b=><option key={b} value={b}>{b}USDT</option>)}
        </select></label>
      </div>}
    {account&&!error&&<VetoHelixExecutionEvidence key={account.id+":"+account.status+":"+base}
      ru={ru} accountId={account.id} venue={account.venue} accountStatus={account.status} market="futures" base={base}
      load={async signal=>{
        const query=new URLSearchParams({view:"futures-position",accountId:account.id,base});
        const result=await read(identity,"?"+query,signal);
        return result["snapshot"];
      }}/>}
  </>;
}

/** Strategy release records, not research conclusions or permission to submit. */
type ReleaseRecord={id:string;strategy:string;version:string;expiresAt:string};
function isRelease(x:unknown):x is ReleaseRecord {
  return record(x)&&typeof x["id"]==="string"&&typeof x["strategy"]==="string"&&
    typeof x["version"]==="string"&&typeof x["expiresAt"]==="string"&&Number.isFinite(Date.parse(x["expiresAt"]));
}
export function VetoHelixStrategyReleases({ru}:{ru:boolean}){
  const {identity,phase,generation}=useHelixReadIdentity();
  return <section className="vh-master-portfolio vi-panel" data-helix-strategy-releases>
    <header><span className="vhx-eyebrow">HELIX / STRATEGY RELEASES</span>
      <h3>{ru?"Реестр допусков стратегии":"Strategy release registry"}</h3>
      <p>{ru?"Версии из существующего серверного реестра для выбранного счёта и рынка. Запись не подтверждает торговое преимущество, работу бота или разрешение на ордер.":"Versions returned by the existing server registry for the selected account and market. A release record is not proof of edge, bot activity or order authorization."}</p>
    </header>
    {phase==="checking"?<p role="status">{ru?"Проверяем сессию…":"Checking session…"}</p>:
      phase==="visitor"?<p>{ru?"Войдите для просмотра реестра своего счёта.":"Sign in to view your account's registry."}</p>:
      phase==="unavailable"?<p role="alert">{ru?"Сессия недоступна.":"Session unavailable."}</p>:
      identity?<AccountReleases key={generation} identity={identity} ru={ru}/>:null}
    <a className="vhx-secondary" href="/helix-private?view=risk&mode=live">{ru?"Открыть отдельный мандат Live":"Open separate Live mandate"}</a>
  </section>;
}
function AccountReleases({identity,ru}:{identity:Identity;ru:boolean}){
  const [accounts,setAccounts]=useState<Account[]|null>(null);
  const [accountError,setAccountError]=useState(false);
  const [accountId,setAccount]=useState("");
  const [market,setMarket]=useState<"spot"|"futures">("spot");
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const abort=new AbortController();
    setAccounts(null);setAccountError(false);
    void read(identity,"",abort.signal).then(payload=>{
      const raw=payload["accounts"];
      if(!Array.isArray(raw)||!raw.every(isAccount))throw Error("ACCOUNTS_UNAVAILABLE");
      if(abort.signal.aborted)return;
      const list=raw.filter(a=>a.mode==="live"&&a.status!=="REVOKED");
      setAccounts(list);setAccount(old=>list.some(a=>a.id===old)?old:list[0]?.id??"");
    }).catch(()=>{if(!abort.signal.aborted)setAccountError(true);});
    return()=>abort.abort();
  },[identity,revision]);
  const account=accounts?.find(a=>a.id===accountId);
  return <>
    <button type="button" className="vi-action" onClick={()=>{setAccounts(null);setAccountError(false);setRevision(n=>n+1);}}>{ru?"Обновить реестр":"Refresh registry"}</button>
    {accountError?<p role="alert">{ru?"Список счетов не подтверждён.":"Account listing unavailable."}</p>:
      accounts===null?<p role="status">{ru?"Загрузка счетов…":"Loading accounts…"}</p>:
      accounts.length===0?<p>{ru?"Нет зарегистрированных Mainnet-счетов в ответе.":"No registered Mainnet accounts returned."}</p>:
      <div className="vh-master-portfolio-select">
        <label>{ru?"Биржа и счёт":"Exchange account"}<select value={accountId} onChange={e=>setAccount(e.currentTarget.value)}>
          {accounts.map(a=><option key={a.id} value={a.id}>{a.venue.toUpperCase()} · {a.id.slice(0,8)}</option>)}</select></label>
        <label>{ru?"Рынок":"Market"}<select value={market} onChange={e=>setMarket(e.currentTarget.value==="futures"?"futures":"spot")}><option value="spot">Spot</option><option value="futures">Futures</option></select></label>
      </div>}
    {account&&<ReleaseRows key={account.id+":"+market+":"+revision} identity={identity} accountId={account.id} market={market} ru={ru}/>}
  </>;
}
function ReleaseRows({identity,accountId,market,ru}:{identity:Identity;accountId:string;market:"spot"|"futures";ru:boolean}){
  const [rows,setRows]=useState<ReleaseRecord[]|null>(null);
  const [error,setError]=useState(false);
  const [checked,setChecked]=useState<number|null>(null);
  const [clock,setClock]=useState(()=>Date.now());
  useEffect(()=>{
    const abort=new AbortController();
    const query=new URLSearchParams({view:"bot-releases",accountId,market});
    void read(identity,"?"+query,abort.signal).then(payload=>{
      const raw=payload["releases"];
      if(!Array.isArray(raw)||!raw.every(isRelease))throw Error("RELEASES_UNAVAILABLE");
      if(abort.signal.aborted)return;
      setRows(raw.filter(row=>row.strategy==="HELIX"));setChecked(Date.now());setClock(Date.now());
    }).catch(()=>{if(!abort.signal.aborted)setError(true);});
    const timer=window.setInterval(()=>setClock(Date.now()),15_000);
    return()=>{abort.abort();window.clearInterval(timer);};
  },[identity,accountId,market]);
  if(error)return <p role="alert">{ru?"Реестр допусков недоступен.":"Release registry unavailable."}</p>;
  if(rows===null)return <p role="status">{ru?"Проверяем реестр…":"Reading registry…"}</p>;
  return <div className="vh-master-release-rows">
    {checked!==null&&<small>{ru?"Ответ получен":"Response received"} · <time dateTime={new Date(checked).toISOString()}>{new Date(checked).toISOString()}</time></small>}
    {rows.length===0?<p>{ru?"В ответе нет записей HELIX для этого счёта и рынка.":"No HELIX release records returned for this account and market."}</p>:rows.map(row=>
      <article key={row.id}><div><strong>{row.version}</strong><small>HELIX · {market.toUpperCase()}</small></div>
      <div><span>{Date.parse(row.expiresAt)>clock?(ru?"Срок не истёк":"Not expired"):(ru?"Срок истёк":"Expired")}</span>
      <time dateTime={row.expiresAt}>{new Date(row.expiresAt).toISOString()}</time></div></article>)}
    <p>{ru?"Срок действия не подтверждает актуальность отзыва, разрешения ключа или Risk Firewall. Повторите проверку перед использованием.":"Expiry alone does not confirm revocation state, key permissions or Risk Firewall. Refresh before use."}</p>
  </div>;
}
