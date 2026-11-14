/**
 * V171 / opt-in owner-local comparison of a downloaded V170 research receipt
 * with the already owner-scoped V140 server Paper chain.
 * NEVER sends an uploaded file to Supabase or persists it anywhere.
 */
import {useEffect,useRef,useState} from "react";
import {FileCheck2,ShieldAlert} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import type {PaperDecisionChain} from "@/domain/veto-charts-v140-paper-chain";
import {auditV171ResearchPaperRelationship,type V171PaperLinkAudit,
  type V171LinkStatus} from "@/domain/veto-charts-v171-research-paper-audit";
import "./veto-charts-v171-paper-evidence-compare.css";

const client=vetoChartsSupabase();
const MAX_RESEARCH_FILE_BYTES=250_000;
const labels:Record<V171LinkStatus,{ru:string;en:string}>={
  INVALID_LOCAL_RESEARCH_RECEIPT:{
    ru:"Локальный паспорт повреждён или не соответствует алгоритму. Сверка запрещена.",
    en:"Local receipt is corrupt or does not match the algorithm. Comparison withheld.",
  },
  SERVER_PAPER_CHAIN_UNAVAILABLE:{
    ru:"Серверный Paper-журнал недоступен. Связь не проверена.",
    en:"Server Paper ledger unavailable. Relationship not checked.",
  },
  INVALID_SERVER_PAPER_CHAIN:{
    ru:"Серверный Paper-журнал не прошёл проверку. Связь не подтверждена.",
    en:"Server Paper ledger failed validation. No verified relationship.",
  },
  DIFFERENT_MARKET:{
    ru:"Разные торговые активы. Нельзя присвоить исследованию эту Paper-сделку.",
    en:"Different markets. This Paper activity cannot be attributed to research.",
  },
  DIFFERENT_VENUE:{
    ru:"Разные источники / типы рынков. Нельзя приписывать Binance-исследованию Hyperliquid Paper.",
    en:"Different venues / market types. Binance research cannot claim Hyperliquid Paper.",
  },
  UNLINKED_RESEARCH_AND_PAPER:{
    ru:"Актив и источник совместимы, но связь исследования с Paper Run НЕ записана сервером.",
    en:"Base market and venue are compatible, but the research-to-Paper link is NOT server-recorded.",
  },
};

type CompareState={kind:"idle"|"checking"|"ready"|"error";audit:V171PaperLinkAudit|null};
export function VetoChartsV171PaperEvidenceCompare({ru,chain,runId,ownerId}:{
  ru:boolean;chain:PaperDecisionChain;runId:string;ownerId:string;
}){
  const generation=useRef(0);
  const [state,setState]=useState<CompareState>({kind:"idle",audit:null});
  useEffect(()=>()=>{generation.current++;},[]);
  const onFile=async(file:File|undefined)=>{
    const request=++generation.current;
    setState({kind:"checking",audit:null});
    try{
      if(!file || !file.name.toLowerCase().endsWith(".json") ||
         file.size<1 || file.size>MAX_RESEARCH_FILE_BYTES ||
         !client || chain.paper_run_id!==runId || chain.public_observer)
        throw new Error("INVALID_IMPORT");
      const first=await client.auth.getUser();
      if(first.error || first.data.user?.id!==ownerId)
        throw new Error("OWNER_NOT_VERIFIED");
      const text=await file.text();
      if(text.length>MAX_RESEARCH_FILE_BYTES)throw new Error("INVALID_IMPORT_SIZE");
      const packet:unknown=JSON.parse(text);
      // The module validates digest, exact algorithm and V140 keys. Even a
      // compatible market remains NOT_LINKED until a server association exists.
      const audit=await auditV171ResearchPaperRelationship({
        localReceipt:packet,rawPaperChain:chain,
        expectedPaperRunId:runId,publicObserver:false,
      });
      const second=await client.auth.getUser();
      if(second.error || second.data.user?.id!==ownerId)
        throw new Error("OWNER_CHANGED");
      if(request!==generation.current)return;
      setState({kind:"ready",audit});
    }catch{
      if(request===generation.current)setState({kind:"error",audit:null});
    }
  };
  return <section className="v171-proof-compare" data-v171-proof-compare>
    <div className="v171-proof-head">
      <strong><FileCheck2 size={15} aria-hidden="true"/> VETO / DECISION LINK AUDIT</strong>
      <small>{ru?"Только локальная сверка · без загрузки в облако":
        "Local-only comparison · no cloud upload"}</small>
    </div>
    <p>{ru?
      "Проверьте скачанный в Strategy Proof Desk JSON-паспорт на соответствие этому Paper Run. Совпадение тикера НЕ доказывает связь со сделкой.":
      "Compare a JSON receipt exported from Strategy Proof Desk with this Paper Run. Matching tickers do NOT establish a trade link."}</p>
    <label className="v171-proof-upload">
      <FileCheck2 size={15} aria-hidden="true"/>
      <span>{ru?"Выбрать паспорт исследования (.json)":"Choose research receipt (.json)"}</span>
      <input type="file" accept=".json,application/json" aria-label={ru?
        "Проверить локальный JSON-паспорт исследования":
        "Verify local research receipt JSON"}
        onChange={event=>{
          const file=event.currentTarget.files?.[0];
          event.currentTarget.value="";
          void onFile(file);
        }}/>
    </label>
    {state.kind==="checking"&&<p role="status">{ru?
      "Проверяем паспорт и доступ к Paper-журналу…":
      "Verifying receipt and Paper ledger access…"}</p>}
    {state.kind==="error"&&<p className="v171-proof-warning" role="alert">
      <ShieldAlert size={15} aria-hidden="true"/>
      {ru?"Не удалось проверить файл или права доступа. Ничего не привязано.":
        "File or owner access cannot be verified. Nothing was linked."}
    </p>}
    {state.kind==="ready"&&state.audit&&<div className="v171-proof-result"
      data-v171-proof-status={state.audit.status} role="status">
      <strong>{state.audit.status==="UNLINKED_RESEARCH_AND_PAPER"?
        (ru?"НЕ СВЯЗАНО":"NOT LINKED"):(ru?"СВЯЗЬ ОТКЛОНЕНА":"LINK WITHHELD")}</strong>
      <p>{labels[state.audit.status][ru?"ru":"en"]}</p>
      {state.audit.researchDecisionId&&<code>{state.audit.researchDecisionId}</code>}
      <small>{ru?"Подтверждённый результат по этой связи: — · Атрибутируемый PnL: —":
        "Attributed outcome: — · Attributable PnL: —"}</small>
    </div>}
  </section>;
}
