import { Activity, AlertTriangle, CheckCircle2, Clock3, Database, FileSearch, HardDrive, ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import "./discovery-integrity-console.css";

type SourceProof = {
  hypothesis_id:string;symbol:string;pattern:string;direction:string;
  baseline_request_id:number;quote_received_at:string;registered_at:string;target_at:string;
  entry_price:number|string;threshold_pct:number|string;
  baseline_source_price:number|string|null;baseline_source_at:string|null;
  outcome_id:string|null;outcome_status:string|null;future_request_id:number|null;
  future_received_at:string|null;future_price:number|string|null;
  observed_return_pct:number|null;assessed_at:string|null;
  peer_status:string|null;matched_peer_count:number|null;relative_move_pct:number|null;
  baseline_verified:boolean;outcome_verified:boolean|null;
  proof_status:"PENDING"|"VERIFIED_DATABASE_CHAIN"|"BROKEN_BASELINE"|"BROKEN_OUTCOME";
};
type OpsReceipt = {
  captured_at:string;collector_state:"HEALTHY"|"LAGGING"|"OFFLINE"|"CHAIN_ERROR";
  last_source_at:string|null;recent_ok:number;failed_24h:number;
  batches_total:number;enrollment_total:number;outcomes_total:number;
  broken_chains:number;raw_tick_bytes:number;evidence_bytes:number;
  estimated_raw_bytes_365d:number|null;
};
const dateStr=(date:string|null,ru:boolean)=>{
  const parsed=date?Date.parse(date):NaN;
  if(!Number.isFinite(parsed)) return "—";
  return new Date(parsed).toLocaleString(ru?"ru-RU":"en-GB",{
    timeZone:"UTC",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",
  })+" UTC";
};
const price=(value:number|string|null)=>{
  if(value==null) return "—";
  const parsed=Number(value);
  if(!Number.isFinite(parsed)||parsed<=0) return "—";
  return "$"+parsed.toLocaleString("en-US",{maximumFractionDigits:8,minimumFractionDigits:2});
};
const pct=(value:number|null)=>{
  if(value==null||!Number.isFinite(value))return "—";
  return (value>=0?"+":"")+value.toFixed(3)+"%";
};
const bytes=(value:number|null)=>{
  if(value==null||!Number.isFinite(value)||value<0)return "—";
  if(value<1048576)return (value/1024).toFixed(0)+" KiB";
  if(value<1073741824)return (value/1048576).toFixed(1)+" MiB";
  return (value/1073741824).toFixed(2)+" GiB";
};
function verdict(status:SourceProof["proof_status"],ru:boolean){
  if(status==="VERIFIED_DATABASE_CHAIN")return ru?"ЦЕПОЧКА СОГЛАСОВАНА":"DATABASE CHAIN VERIFIED";
  if(status==="PENDING")return ru?"ОЖИДАЕТ БУДУЩЕЙ ЦЕНЫ":"AWAITING FUTURE RECEIPT";
  return ru?"ОШИБКА ЦЕПОЧКИ":"SOURCE CHAIN MISMATCH";
}

export function DiscoveryIntegrityConsole({now}:{now:number}){
  const {locale}=useI18n(),ru=locale==="ru";
  const proofs=usePublicEvidence<SourceProof>(
    "/veto_discovery_sr_case_proof?select=*&order=registered_at.desc&limit=12",20_000,
  );
  const ops=usePublicEvidence<OpsReceipt>(
    "/veto_discovery_sr_ops_receipts?select=*&order=captured_at.desc&limit=1",30_000,
  );
  const health=ops.rows[0];
  const opsAt=health?Date.parse(health.captured_at):NaN;
  const recent=health && Number.isFinite(opsAt)&&Number.isFinite(now)&&now-opsAt<11*60_000&&now>=opsAt-5000;
  const online=recent&&health.collector_state==="HEALTHY";
  const loadingProofs=proofs.transport==="CONNECTING";
  const loadingOps=ops.transport==="CONNECTING";
  const badRead=["MISSING_ENV","DEGRADED"].includes(proofs.transport)||
    ["MISSING_ENV","DEGRADED"].includes(ops.transport);
  const brokenCases=proofs.rows.filter(c=>c.proof_status==="BROKEN_BASELINE"||c.proof_status==="BROKEN_OUTCOME").length;
  const anyBroken=brokenCases>0||(health?.broken_chains??0)>0;
  return <section className="veto-integrity" aria-labelledby="veto-integrity-title">
    <div className="veto-integrity__header">
      <div>
        <span className="veto-integrity__eyebrow"><FileSearch size={15}/> VETO / EVIDENCE CHAIN & OPERATIONS / 04</span>
        <h4 id="veto-integrity-title">{ru?"Доказательство источника и здоровье сборщика":"Receipt proof chain & collector health"}</h4>
        <p>{ru
          ?"Проверка каждой гипотезы от исходной котировки до результата на будущем ответе биржи. Отдельный серверный журнал показывает задержки, ошибки и рост хранилища."
          :"Recheck each frozen hypothesis from initial price receipt to future exchange response. An independent append-only operational log tracks source lag, ingestion faults and storage growth."}</p>
      </div>
      <span className="veto-integrity__state" data-state={badRead?"error":anyBroken?"error":online?"ok":"unknown"}>
        {badRead||anyBroken?<AlertTriangle size={15}/>:online?<ShieldCheck size={15}/>:<Clock3 size={15}/>}
        {badRead?(ru?"ОШИБКА ДОСТУПА":"READ UNAVAILABLE")
          :anyBroken?(ru?"НАРУШЕНА ЦЕПОЧКА":"CHAIN MISMATCH")
          :online?(ru?"ИСТОЧНИК АКТИВЕН":"SOURCE ACTIVE")
          :loadingOps?(ru?"ПРОВЕРЯЕМ ЖУРНАЛ":"CHECKING SOURCE LEDGER")
          :!health?(ru?"НЕТ ОТЧЁТА":"NO HEALTH RECEIPT")
          :(ru?"СТАТУС НЕ ПОДТВЕРЖДЁН":"STATUS NOT CURRENT")}
      </span>
    </div>
    <div className="veto-integrity__stats">
      <div><small><Activity size={14}/>{ru?"ПАКЕТОВ / 5 МИН":"BATCHES / 5 MIN"}</small>
        <strong>{recent&&!badRead?health.recent_ok:"—"}</strong></div>
      <div><small><AlertTriangle size={14}/>{ru?"ОШИБКИ / 24 Ч":"FAILURES / 24H"}</small>
        <strong>{recent&&!badRead?health.failed_24h:"—"}</strong></div>
      <div><small><HardDrive size={14}/>{ru?"ОБЪЁМ СЫРЫХ ДАННЫХ":"RAW MARKET STORAGE"}</small>
        <strong>{health&&!badRead?bytes(health.raw_tick_bytes):"—"}</strong></div>
      <div><small><Database size={14}/>{ru?"ЭКСТРАПОЛЯЦИЯ НА ГОД":"365-DAY SIZE ESTIMATE"}</small>
        <strong>{health&&!badRead?bytes(health.estimated_raw_bytes_365d):"—"}</strong></div>
    </div>
    <div className="veto-integrity__ops-detail">
      <span><Clock3 size={14}/>{ru?"ПОСЛЕДНИЙ ОТЧЁТ":"LATEST STATUS RECEIPT"} <b>{dateStr(health?.captured_at??null,ru)}</b></span>
      <span>{ru?"СВЕРЕНО ЦЕПОЧЕК С ОШИБКОЙ":"BROKEN PROOF CHAINS"} <b>{health&&!badRead?health.broken_chains:"—"}</b></span>
      <span>{ru?"ДАННЫЕ БИРЖИ":"MARKET DATA AT"} <b>{dateStr(health?.last_source_at??null,ru)}</b></span>
    </div>
    <div className="veto-integrity__cases">
      <div className="veto-integrity__cases-label">
        <strong>{ru?"ПРОВЕРЯЕМЫЕ ИСТОРИИ РЕШЕНИЙ":"AUDITABLE PROSPECTIVE CASES"}</strong>
        <span>{ru?"ПОСЛЕДНИЕ 12 · БЕЗ ВЫДУМАННЫХ ПОБЕД":"LATEST 12 · NO INVENTED WINS"}</span>
      </div>
      {loadingProofs?<div className="veto-integrity__empty" role="status">
        {ru?"Загружаем истории исследований…" : "Loading prospective case receipts…"}
      </div>:badRead?<div className="veto-integrity__error"><AlertTriangle size={17}/>
        {ru?"Источник недоступен, выводы скрыты.":"Source read unavailable; evidence suppressed."}
      </div>:proofs.rows.length===0?<div className="veto-integrity__empty">
        {ru?"Проверенных историй ещё нет. Сигналы не создаются вручную.":"No captured research cases yet. No synthetic results."}
      </div>:proofs.rows.map(c=>{
        const broken=c.proof_status.startsWith("BROKEN");
        const supported=c.outcome_status==="SUPPORTED";
        const failed=c.outcome_status==="NOT_SUPPORTED";
        return <details className="veto-integrity__case" key={c.hypothesis_id} data-status={broken?"broken":failed?"failed":supported?"supported":"pending"}>
          <summary>
            <div className="veto-integrity__case-name">
              <strong>{c.symbol} <em>{c.pattern.replaceAll("_"," ")} / {c.direction}</em></strong>
              <small>{ru?"Зарегистрирована":"Registered"}: {dateStr(c.registered_at,ru)}</small>
            </div>
            <div className="veto-integrity__case-final">
              <strong>{c.outcome_status==="NOT_SUPPORTED"?(ru?"НЕ ПОДТВЕРЖДЕНА":"NOT SUPPORTED"):c.outcome_status==="SUPPORTED"?
                (ru?"ПОДДЕРЖАНА":"SUPPORTED"):c.outcome_status==="MISSING_FUTURE_QUOTE"?(ru?"НЕТ БУДУЩЕЙ ЦЕНЫ":"MISSING QUOTE"):
                (ru?"В ОЖИДАНИИ":"PENDING")}</strong>
              <small>{c.outcome_status?verdict(c.proof_status,ru):verdict("PENDING",ru)}</small>
            </div>
          </summary>
          <div className="veto-integrity__chain">
            <div><small>{ru?"НАЧАЛЬНАЯ КОТИРОВКА":"FROZEN BASELINE"}</small>
              <strong>{price(c.entry_price)}</strong><span>HTTP #{c.baseline_request_id} · {dateStr(c.quote_received_at,ru)}</span>
              <em data-state={c.baseline_verified?"ok":"error"}>{c.baseline_verified?"SOURCE MATCH":"SOURCE MISMATCH"}</em>
            </div>
            <div><small>{ru?"ПЛАНОВЫЙ СРОК":"PRE-REGISTERED TARGET"}</small>
              <strong>{dateStr(c.target_at,ru)}</strong><span>{ru?"Порог":"Threshold"} {Number(c.threshold_pct).toFixed(2)} pp</span>
              <em>{ru?"До будущего результата":"Frozen before future"}</em>
            </div>
            <div><small>{ru?"БУДУЩАЯ КОТИРОВКА":"FUTURE SOURCE RECEIPT"}</small>
              <strong>{price(c.future_price)}</strong><span>{c.future_request_id?"HTTP #"+c.future_request_id:"—"} · {dateStr(c.future_received_at,ru)}</span>
              <em data-state={c.outcome_verified===true?"ok":c.outcome_verified===false?"error":"pending"}>
                {c.outcome_verified===true?"SOURCE MATCH":c.outcome_verified===false?"SOURCE MISMATCH":"PENDING"}</em>
            </div>
          </div>
          <div className="veto-integrity__case-numbers">
            <span>{ru?"ДВИЖЕНИЕ ЦЕНЫ":"SOURCE PRICE MOVE"} <b>{pct(c.observed_return_pct)}</b></span>
            <span>{ru?"СРАВНИМЫХ АКТИВОВ":"MATCHED PEERS"} <b>{c.matched_peer_count??"—"}</b></span>
            <span>{ru?"ПРЕВЫШЕНИЕ КОНТРОЛЯ":"EXCESS VS PEERS"} <b>{pct(c.relative_move_pct)}</b></span>
          </div>
          <div className="veto-integrity__case-disclaimer"><CheckCircle2 size={14}/>
            {ru?"Сверка неизменяемых записей внутри PostgreSQL. Не криптографическое подтверждение биржи и не доказательство прибыльности.":
            "Internal PostgreSQL receipt reconciliation, NOT exchange cryptographic attestation and NOT verified investment performance."}</div>
        </details>;
      })}
    </div>
    <footer className="veto-integrity__caution"><AlertTriangle size={15}/>
      <span>{ru
        ?"Прогноз объёма хранения — приблизительная экстраполяция от фактического размера таблицы, а не счёт за Supabase. Сырой журнал пока не ограничен по сроку хранения; очищать доказательные исходные котировки нельзя без отдельной политики архивации."
        :"365-day storage size is a rough extrapolation from PostgreSQL relation size, NOT a Supabase invoice. Raw market receipts currently have no retention limit. Never erase cited evidence without a separately designed archive policy."}</span>
    </footer>
  </section>;
}
