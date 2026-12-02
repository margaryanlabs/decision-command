/** Verified, read-only Paper decision chain. Client cannot create or link events. */
import {lazy,Suspense,useEffect,useRef,useState} from "react";
import {ChevronDown,GitCommitHorizontal,RefreshCw,ShieldCheck,ShieldAlert} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {parseV140PaperDecisionChain,type PaperDecisionChain} from "@/domain/veto-charts-v140-paper-chain";
import "./veto-charts-v140-paper-chain.css";

const VetoV171LocalLinkAudit=lazy(()=>
  import("./veto-charts-v171-paper-evidence-compare").then(m=>({default:m.VetoChartsV171PaperEvidenceCompare})));

const client=vetoChartsSupabase();
type ChainState={kind:"idle"|"loading"|"ready"|"error";value:PaperDecisionChain|null};
const initial:ChainState={kind:"idle",value:null};
const money=(v:number)=>new Intl.NumberFormat("en-US",{
  style:"currency",currency:"USD",maximumFractionDigits:2,
}).format(v);
const short=(v:string|null)=>v?v.length>24?v.slice(0,13)+"…"+v.slice(-8):v:"—";
const clock=(v:string,ru:boolean)=>new Date(v).toLocaleString(ru?"ru-RU":"en-GB",{
  timeZone:"UTC",year:"numeric",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",
})+" UTC";

export function VetoChartsV140PaperDecisionChain({ru,runId,publicObserver,ownerId,authRevision}:{
 ru:boolean;runId:string;publicObserver:boolean;ownerId:string|null;authRevision:number;
}){
 const [opened,setOpened]=useState(false);
 const [reload,setReload]=useState(0);
 const [state,setState]=useState<ChainState>(initial);
 const generation=useRef(0);
 useEffect(()=>{
   const request=++generation.current;
   let active=true;
   setState(initial);
   if(!opened)return()=>{active=false;generation.current++;};
   const load=async()=>{
     setState({kind:"loading",value:null});
     try{
       if(!client)throw Error("CHARTS_IDENTITY_UNAVAILABLE");
       let firstOwner:string|null=null;
       if(!publicObserver){
         const first=await client.auth.getUser();
         if(first.error||!first.data.user||first.data.user.id!==ownerId)
           throw Error("PAPER_OWNER_NOT_VERIFIED");
         firstOwner=first.data.user.id;
       }
       const {data,error}=await client.rpc("veto_chart_paper_decision_chain_v140",{
         p_run_id:runId,p_limit:20,
       });
       if(error)throw error;
       if(!publicObserver){
         const second=await client.auth.getUser();
         if(second.error||second.data.user?.id!==firstOwner||
           firstOwner!==ownerId)throw Error("PAPER_OWNER_CHANGED");
       }
       const parsed=parseV140PaperDecisionChain(data,runId,publicObserver);
       if(!parsed)throw Error("PAPER_CHAIN_INVALID_RESPONSE");
       if(active&&request===generation.current)setState({kind:"ready",value:parsed});
     }catch{
       if(active&&request===generation.current)setState({kind:"error",value:null});
     }
   };
   void load();
   return()=>{active=false;generation.current++;};
 },[opened,runId,publicObserver,ownerId,authRevision,reload]);
 return <details className="v140-paper-chain" data-v140-paper-chain
   onToggle={event=>setOpened(event.currentTarget.open)}>
   <summary><GitCommitHorizontal size={17}/>
     <span><strong>VETO / DECISION → PAPER → OUTCOME</strong>
       <small>{ru?"Серверные ключи и реальные виртуальные исполнения":
         "Persisted server keys and observed modeled fills"}</small></span>
     <ChevronDown size={16}/></summary>
   {opened&&<div className="v140-chain-body">
     <header><span>{ru?"ПОДТВЕРЖДЁННЫЙ PAPER-ЖУРНАЛ":"SERVER-RECORDED PAPER LEDGER"}</span>
       <button type="button" onClick={()=>setReload(x=>x+1)} aria-label={ru?"Обновить цепочку":"Refresh chain"}>
         <RefreshCw size={14}/>{ru?"Обновить":"Refresh"}</button></header>
     <p className="v140-chain-intro">{ru?
       "Decision ID — сохранённый ключ (Run ID + временной слот). Paper Run ID — реальный идентификатор бота. Outcome ID появляется только для фактического закрытия виртуальной позиции.":
       "Decision ID is the persisted (Run ID + time slot) key. Paper Run ID is the actual bot identifier. Outcome ID exists only for a recorded virtual close."}</p>
     {state.kind==="loading"?<p role="status">{ru?"Сверяем серверные записи…":"Checking server records…"}</p>:
      state.kind==="error"?<p role="alert" className="v140-chain-error"><ShieldAlert size={15}/>
        {ru?"Не удалось подтвердить цепочку. Результаты скрыты до успешной проверки.":
         "Could not verify the chain; results are withheld."}</p>:
      state.kind==="ready"&&state.value?<div data-v140-chain-verified>
        <div className="v140-chain-identity"><b>RUN ID</b>
          <code title={state.value.paper_run_id}>{state.value.paper_run_id}</code>
          <span>{state.value.symbol} · {state.value.strategy}</span></div>
        {!publicObserver&&ownerId&&<Suspense fallback={null}>
          <VetoV171LocalLinkAudit
            key={runId+":"+ownerId+":"+authRevision}
            ru={ru} chain={state.value} runId={runId} ownerId={ownerId}/>
        </Suspense>}
        {state.value.records.length?<div className="v140-chain-entries">
          {state.value.records.map(item=><article key={item.decision_id} className="v140-chain-row"
            data-v140-record-state={item.state}>
            <header><b data-action={item.decision}>{item.decision}</b>
              <time>{clock(item.slot,ru)}</time></header>
            <dl>
              <div><dt>DECISION ID</dt><dd title={item.decision_id}><code>{short(item.decision_id)}</code></dd></div>
              <div><dt>PAPER RUN ID</dt><dd title={item.paper_run_id}><code>{short(item.paper_run_id)}</code></dd></div>
              <div><dt>EXECUTION ID</dt><dd title={item.execution_id??undefined}><code>{short(item.execution_id)}</code></dd></div>
              <div><dt>OUTCOME ID</dt><dd title={item.outcome_id??undefined}><code>{short(item.outcome_id)}</code></dd></div>
            </dl>
            <div className="v140-chain-state">{item.state==="CLOSED_MODELED_OUTCOME"&&
              typeof item.realized_pnl_usd==="number"?
              <span>{ru?"Реализованный Paper P&L":"Realized Paper P&L"}:
                <strong data-pnl={item.realized_pnl_usd<0?"down":"up"}>
                  {money(item.realized_pnl_usd)}</strong></span>:
              item.state==="OPEN_NO_REALIZED_OUTCOME"?
              <span>{ru?"Виртуальная позиция открыта · результат ещё не зарегистрирован":
                "Virtual position opened · no realized outcome yet"}</span>:
              <span>{ru?"Расхождение записей: исполнение не подтверждено":
                "Ledger mismatch: execution not verified"}</span>}
              <small><ShieldCheck size={12}/>{item.audit_record_status==="V117_AUDIT_RECORDS_PRESENT"?
                (ru?"Аудит-записи V117 присутствуют":"V117 audit rows present"):
                (ru?"До V117 или аудит недоступен":"Pre-V117 or audit unavailable")}</small>
            </div>
          </article>)}</div>:
          <p role="status">{ru?"Сервер пока не записал открытий или закрытий Paper-сделок.":
            "No server-recorded Paper opens or closes yet."}</p>}
      </div>:null}
     <p className="v140-chain-disclaimer">{ru?
       "Это данные виртуального Paper Bot, не реальные ордера. Наличие аудит-хешей не равно независимому подтверждению доходности. Связь с отдельной Chart Decision Card пока не записывается сервером.":
       "These are modeled Paper events, not real orders. Audit hashes do not independently prove performance. The separate chart Decision Card is not yet server-linked."}</p>
   </div>}
 </details>;
}
