import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import type { ChartContext } from "@/domain/chart-intelligence";
import { isSupportedProspectiveCaptureSymbol } from "@/domain/chart-prospective-memory";
import {reviewProspectiveDecisionMemory, type MemoryReviewResult} from "@/domain/veto-decision-memory-review";
import "./veto-charts-prospective-memory.css";
import {VetoDecisionAiHandoff} from "./veto-decision-ai-handoff";
import {LIBRARY_FILTERS,selectLibraryReceipts,libraryReceiptExport,type LibraryFilter} from "@/domain/veto-intelligence-library";
const VetoChartsV122EvidencePassport=lazy(()=>import("./veto-charts-v122-evidence-passport")
  .then(m=>({default:m.VetoChartsV122EvidencePassport})));

type RecordItem = {
  receipt_id: string;
  recorded_at: string;
  observed_close_at: string;
  symbol: string;
  timeframe: string;
  observed_price: number;
  receipt_sha256: string;
  hypotheses: Array<{direction: string; trigger: number | null; lower: number | null; upper: number | null}>;
  outcomes: Array<{receipt_id: string; direction: string; result: string; evaluated_through: string; recorded_at: string}>;
};
type MemoryState = "loading" | "ready" | "auth" | "not-ready" | "unavailable";
const displayTime = (s: string) =>
  new Date(s).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }) + " UTC";

const outcomeLabels: Record<string, [string, string]> = {
  TRIGGERED: ["Условие подтверждено", "Trigger confirmed"],
  TRIGGERED_THEN_INVALIDATED: ["Подтверждено, затем отменено", "Triggered, then invalidated"],
  INVALIDATED_BEFORE_TRIGGER: ["Отменено до подтверждения", "Invalidated before trigger"],
  NOT_TRIGGERED: ["Условие не наступило", "Condition not triggered"],
  RANGE_HELD: ["Диапазон сохранился", "Range held"],
  RANGE_BROKEN: ["Диапазон нарушен", "Range broken"],
  CENSORED: ["Данных недостаточно", "Insufficient evidence"],
};
const explainOutcome = (result: string, ru: boolean) =>
  outcomeLabels[result]?.[ru ? 0 : 1] ?? result;

type ProspectiveMemoryProps = { ru: boolean } & (
  { context: ChartContext; ownerId?: never; onOpenJournal?: never } |
  { context?: never; ownerId: string; onOpenJournal?: () => void }
);

export function VetoChartsProspectiveMemory({ context, ru, ownerId, onOpenJournal }: ProspectiveMemoryProps) {
  // The account reuses the same owner-scoped history, without chart writes.
  const readOnly = context === undefined;
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [libraryQuery,setLibraryQuery]=useState("");
  const [libraryFilter,setLibraryFilter]=useState<LibraryFilter>("ALL");
  const [exportMessage,setExportMessage]=useState("");
  const exportRevision=useRef(0);
  const libraryMode=readOnly&&!onOpenJournal;
  const [selectedPassport,setSelectedPassport]=useState<string|null>(null);
  const revision=useRef(0);
  const observedOwner=useRef<string|null>(null);
  // Separate mutation lifetime from ordinary refreshes. An old completion must
  // never write UI state or unlock a new owner's request.
  const mutationEpoch=useRef(0);
  const mutationLock=useRef(false);
  const [review, setReview] = useState<MemoryReviewResult|null>(null);
  const [state, setState] = useState<MemoryState>("loading");
  const [busy, setBusy] = useState(false);
  const [writeEnabled, setWriteEnabled] = useState(false);
  const [message, setMessage] = useState("");
  const captureSupported = context ? isSupportedProspectiveCaptureSymbol(context.symbol) : false;
  const load = useCallback(async (signal?: AbortSignal) => {
    const request=++revision.current;
    try {
      const client = vetoChartsSupabase();
      const before = await client?.auth.getUser();
      const verifiedOwner = before?.data.user?.id;
      const session = await client?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (!token || before?.error || session?.error || !verifiedOwner ||
          session?.data.session?.user.id !== verifiedOwner ||
          (ownerId !== undefined && verifiedOwner !== ownerId)) { if (!signal?.aborted && request===revision.current) {
        setRecords([]);setReview(null);setWriteEnabled(false);setSelectedPassport(null);setState("auth");
      } return; }
      if(signal?.aborted||request!==revision.current)return;
      observedOwner.current=verifiedOwner;
      const response = await fetch("/api/charts-memory", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
      });
      const data: unknown = await response.json();
      if(response.status===503 && data&&typeof data==="object"&&
         !Array.isArray(data) &&
         (data as Record<string,unknown>)["code"]==="MEMORY_NOT_READY"){
        if(!signal?.aborted&&request===revision.current){
          setRecords([]);setReview(null);setWriteEnabled(false);
          setSelectedPassport(null);setState("not-ready");
        }
        return;
      }
      if (!response.ok || !data || typeof data !== "object" ||
          !Array.isArray((data as {receipts?: unknown}).receipts))
        throw Error("MEMORY_UNAVAILABLE");
      // Independently re-derive the safe, capped projection from the
      // authenticated receipts. Never display stale or mismatched statistics.
      const payload=data as {receipts:unknown[];review?:unknown;writeEnabled?:unknown};
      const derived=reviewProspectiveDecisionMemory(payload.receipts);
      if(derived.state==="WITHHELD"||!payload.review||
          JSON.stringify(derived)!==JSON.stringify(payload.review))
        throw Error("MEMORY_REVIEW_INTEGRITY_FAILED");
      const after = await client?.auth.getUser();
      if (signal?.aborted||request!==revision.current) return;
      if (after?.error || after?.data.user?.id !== verifiedOwner) {
        setRecords([]);setReview(null);setWriteEnabled(false);setSelectedPassport(null);setState("auth");
        return;
      }
      setRecords(payload.receipts as RecordItem[]);
      setReview(derived);
      setWriteEnabled((data as {writeEnabled?: unknown}).writeEnabled === true);
      setState("ready");
    } catch {
      if (!signal?.aborted&&request===revision.current) {
        setRecords([]);setReview(null);setWriteEnabled(false);setSelectedPassport(null);
        setState("unavailable");
      }
    }
  }, [ownerId]);
  useEffect(() => {
    const controller = new AbortController();
    let reloadTimer: number | undefined;
    const subscription=vetoChartsSupabase()?.auth.onAuthStateChange((event,session)=>{
      if(event==="INITIAL_SESSION")return;
      const next=event==="SIGNED_OUT"?null:session?.user.id??null;
      if(next!==null&&next===observedOwner.current)return;
      observedOwner.current=next;
      mutationEpoch.current++;mutationLock.current=false;
      revision.current++;
      controller.abort();
      setRecords([]);setReview(null);setWriteEnabled(false);
      setLibraryQuery("");setLibraryFilter("ALL");setExportMessage("");
      setSelectedPassport(null);setState("auth");setMessage("");setBusy(false);
      // Do not call Supabase auth methods inside its auth-state callback.
      window.clearTimeout(reloadTimer);
      if(next&&(ownerId===undefined||next===ownerId))reloadTimer = window.setTimeout(() => { void load(); }, 0);
    });
    void load(controller.signal);
    return () => {revision.current++;mutationEpoch.current++;mutationLock.current=false;observedOwner.current=null;controller.abort();window.clearTimeout(reloadTimer);subscription?.data.subscription.unsubscribe();};
  }, [load,ownerId]);
  const mutationCurrent=(epoch:number,owner:string)=>mutationEpoch.current===epoch&&observedOwner.current===owner;
  async function mutationToken(epoch:number,owner:string) {
    const client=vetoChartsSupabase();
    if(!client||!mutationCurrent(epoch,owner))return null;
    const before=await client.auth.getUser();
    const session=await client.auth.getSession();
    if(!mutationCurrent(epoch,owner)||before.error||before.data.user?.id!==owner||
      session.error||session.data.session?.user.id!==owner)return null;
    return session.data.session.access_token;
  }
  async function mutationVerified(epoch:number,owner:string) {
    if(!mutationCurrent(epoch,owner))return false;
    const after=await vetoChartsSupabase()?.auth.getUser();
    return mutationCurrent(epoch,owner)&&!after?.error&&after?.data.user?.id===owner;
  }
  async function capture() {
    if (!context || !captureSupported || !writeEnabled || busy || context.replaying || context.result.status !== "READY") return;
    const owner=observedOwner.current;
    if(!owner||mutationLock.current||state!=="ready")return;
    const epoch=mutationEpoch.current;
    mutationLock.current=true;
    setBusy(true); setMessage("");
    try {
      const token = await mutationToken(epoch,owner);
      if(!mutationCurrent(epoch,owner))return;
      if (!token) { setRecords([]);setReview(null);setWriteEnabled(false);setSelectedPassport(null);setState("auth"); return; }
      const response = await fetch("/api/charts-memory", {
        method: "POST", cache:"no-store", signal:AbortSignal.timeout(12000),
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({symbol: context.symbol, interval: context.interval}),
      });
      const data: unknown = await response.json();
      if(!await mutationVerified(epoch,owner)){
        if(mutationCurrent(epoch,owner)){setRecords([]);setReview(null);setWriteEnabled(false);setSelectedPassport(null);setState("auth");}
        return;
      }
      const code = data && typeof data === "object"
        ? String((data as {code?: string;status?: string}).code ??
                 (data as {code?: string;status?: string}).status ?? "")
        : "";
      if (response.status === 201) {
        setMessage(ru ? "Гипотеза зафиксирована на сервере. Это ещё не проверенный прогноз."
          : "Server receipt recorded. This is not a validated forecast.");
        await load();
      } else if (response.status === 409) {
        setMessage(ru ? "Этот рыночный срез уже сохранён. Повторная запись не нужна."
          : "This source snapshot has already been recorded.");
        await load();
      } else if (response.status === 429 && code === "TOO_SOON") {
        setMessage(ru ? "Повторная фиксация этого рынка доступна через минуту."
          : "Capture for this market is limited to one request per minute.");
      } else if (code === "NO_CAPTUREABLE_SCENARIO") {
        setMessage(ru ? "Нет подтверждённой гипотезы для фиксации."
          : "No evidence-backed hypothesis is currently available.");
      } else {
        setMessage(ru ? "Серверный журнал пока недоступен. Локальная запись не выдаётся за серверную."
          : "Server ledger unavailable. No local entry was substituted.");
      }
    } catch {
      if(mutationCurrent(epoch,owner))setMessage(ru ? "Не удалось подтвердить запись на сервере." : "Server confirmation failed.");
    } finally {
      if(mutationCurrent(epoch,owner)){mutationLock.current=false;setBusy(false);}
    }
  }
  async function assess(receiptId: string) {
    if (readOnly || !writeEnabled || busy) return;
    const owner=observedOwner.current;
    if(!owner||mutationLock.current||state!=="ready")return;
    const epoch=mutationEpoch.current;
    mutationLock.current=true;
    setBusy(true); setMessage("");
    try {
      const token = await mutationToken(epoch,owner);
      if(!mutationCurrent(epoch,owner))return;
      if (!token) { setRecords([]);setReview(null);setWriteEnabled(false);setSelectedPassport(null);setState("auth"); return; }
      const response = await fetch("/api/charts-memory-assess", {
        method: "POST", cache:"no-store", signal:AbortSignal.timeout(12000),
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({receiptId}),
      });
      const raw: unknown = await response.json();
      if(!await mutationVerified(epoch,owner)){
        if(mutationCurrent(epoch,owner)){setRecords([]);setReview(null);setWriteEnabled(false);setSelectedPassport(null);setState("auth");}
        return;
      }
      const code = raw && typeof raw === "object"
        ? String((raw as {status?: string; code?: string}).status ??
                 (raw as {status?: string; code?: string}).code ?? "")
        : "";
      if (response.ok && response.status === 200) {
        setMessage(ru ? "Результат записан по закрытым свечам." : "Outcome recorded from closed bars.");
        await load();
      } else if (response.status === 202 && code === "HORIZON_PENDING") {
        setMessage(ru ? "Горизонт ещё не завершён. Оценка преждевременна."
          : "The evaluation horizon has not finished.");
      } else {
        setMessage(ru
          ? "Исход не удалось надёжно подтвердить. Данные не засчитаны."
          : "Outcome could not be verified; no result was scored.");
      }
    } catch {
      if(mutationCurrent(epoch,owner))setMessage(ru ? "Проверка источника сейчас недоступна." : "Source verification unavailable.");
    } finally {
      if(mutationCurrent(epoch,owner)){mutationLock.current=false;setBusy(false);}
    }
  }
  const selected=libraryMode&&state==="ready"?selectLibraryReceipts(records,libraryQuery,libraryFilter):records;
  async function exportIndex(){
    if(!libraryMode||state!=="ready"||!ownerId||observedOwner.current!==ownerId)return;
    const generation=revision.current,selectionGeneration=++exportRevision.current;
    setExportMessage("");
    try{
      const user=await vetoChartsSupabase()?.auth.getUser();
      if(generation!==revision.current||selectionGeneration!==exportRevision.current||observedOwner.current!==ownerId)return;
      if(user?.error||user?.data.user?.id!==ownerId)throw Error("AUTH_REQUIRED");
      const json=libraryReceiptExport(records,libraryQuery,libraryFilter,Date.now());
      if(json===null)throw Error("EXPORT_UNAVAILABLE");
      const url=URL.createObjectURL(new Blob([json],{type:"application/json"}));
      try{const a=document.createElement("a");a.href=url;a.download="veto-library-receipt-index.json";a.click();}
      finally{window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
    }catch{if(generation===revision.current&&selectionGeneration===exportRevision.current)setExportMessage(ru?"Не удалось подготовить экспорт.":"Export could not be prepared.");}
  }
  if (readOnly && onOpenJournal) {
    const latest = state === "ready" ? [...records].sort((a,b)=>Date.parse(b.recorded_at)-Date.parse(a.recorded_at))[0] : undefined;
    return <section className="pcc-brief-decisions" aria-label={ru?"Последние решения":"Recent decisions"} data-pcc-decision-brief data-state={state}>
      <header><div><small>VETO / DECISION MEMORY</small><h3>{ru?"Что требует внимания":"Decisions to review"}</h3></div>
        <button className="vi-action" type="button" onClick={()=>{setState("loading");void load();}} disabled={state==="loading"}>{ru?"Обновить":"Refresh"}</button></header>
      {state!=="ready" && <p role="status">{state==="loading"?(ru?"Проверяем серверную историю…":"Checking server history…"):state==="auth"?(ru?"Требуется подтверждённый вход.":"Verified sign-in required."):state==="not-ready"?(ru?"Серверная память не подключена.":"Server memory not configured."):(ru?"История недоступна. Результаты не подставлены.":"History unavailable. No results substituted.")}</p>}
      {state==="ready" && review && <>
        <p>{ru?"Последние 20 записей · условные гипотезы, не сделки":"Latest 20 receipts · conditional hypotheses, not trades"}</p>
        <div className="pcc-brief-metrics">
          <div><small>{ru?"Записей":"Receipts"}</small><strong>{review.receiptCount}</strong></div>
          <div><small>{ru?"Ожидают проверки":"Pending hypotheses"}</small><strong>{review.pendingCount}</strong></div>
          <div><small>{ru?"Условия отменены":"Invalidated conditions"}</small><strong>{review.invalidatedCount}</strong></div>
          <div><small>{ru?"Недостаточно данных":"Insufficient evidence"}</small><strong>{review.censoredCount}</strong></div>
        </div>
        {latest?<div className="pcc-brief-latest"><strong>{latest.symbol} · {latest.timeframe}</strong><time dateTime={latest.recorded_at}>{new Date(latest.recorded_at).toLocaleString(ru?"ru-RU":"en-GB",{dateStyle:"short",timeStyle:"short",timeZone:"UTC"})} UTC</time></div>:<p>{ru?"Серверных записей пока нет.":"No server receipts yet."}</p>}
      </>}
      {latest && ownerId && <VetoDecisionAiHandoff symbol={latest.symbol} ru={ru}/>}
      <button className="vi-action" type="button" onClick={onOpenJournal}>{ru?"Открыть память решений":"Open decision memory"}</button>
    </section>;
  }
  return (
    <section className="v11-prospective-memory" aria-label={ru?"Рыночная память VETO":"Prospective Market Memory"}>
      <header className="v11-prospective-memory-head">
        <div>
          <span className="v11-prospective-eyebrow">{ru?"ЖУРНАЛ ГИПОТЕЗ":"PROSPECTIVE MEMORY"}</span>
          <h3>{readOnly ? (ru ? "Личная память решений" : "Private Decision Memory") : (ru ? "Рыночная память VETO" : "VETO Market Memory")}</h3>
        </div>
        <span className="v11-prospective-state" data-state={state}>
          {state === "ready" ? (ru ? "Сервер" : "Server")
            : state === "auth" ? (ru ? "Нужен вход" : "Sign in")
            : state === "loading" ? "…" : state==="not-ready"?
               (ru?"Не подключено":"Setup required"):
               (ru ? "Недоступно" : "Unavailable")}
        </span>
      </header>
      <p>
        {ru
          ? "Новая гипотеза пересчитывается на сервере и получает фактическое время записи. Исторический Replay нельзя выдать за сделанный тогда прогноз."
          : "Each hypothesis is reconstructed from exchange data on the server and timestamped when issued. Historical Replay is not a past-issued prediction."}
      </p>
      <div className="v11-prospective-actions">
        {context && <button type="button" disabled={!captureSupported || !writeEnabled || busy || context.replaying || context.result.status !== "READY" || state !== "ready"}
          onClick={() => void capture()}>
          {busy ? (ru ? "Проверяем…" : "Verifying…") : (ru ? "Зафиксировать гипотезу" : "Record hypothesis")}
        </button>}
        <button type="button" disabled={busy} onClick={() => { setState("loading"); void load(); }}>
          {ru ? "Обновить" : "Refresh"}
        </button>
      </div>
      {context && state === "ready" && !captureSupported && <p role="status">{ru
        ? "Серверная фиксация гипотез пока поддерживает только BTC, ETH и SOL. Другие рынки можно сохранять локально."
        : "Server hypothesis capture currently supports BTC, ETH and SOL only. Other markets can be saved as local observations."}</p>}
      {!readOnly && state === "ready" && !writeEnabled && <p role="status">{ru
        ? "Серверная история доступна только для чтения. Фиксация и проверка исходов будут включены после технической приёмки."
        : "History is read-only. Capture and outcome verification will be enabled after technical acceptance."}</p>}
      {state === "auth" && <p role="status">{ru ? "Войдите в VETO для серверной памяти." : "Sign in to VETO to use server memory."}</p>}
      {state === "not-ready" && <p role="status" data-v123-memory-readiness>{ru
         ? "Серверная память ещё не подготовлена. Требуется настройка базы и проверка миграции; история не подменяется демоданными."
         : "Server memory setup is incomplete. Database provisioning and migration verification are required; no demo records are substituted."}</p>}
       {state === "unavailable" && <p role="status">{ru ? "Сервер или база недоступны. Никакие результаты не подставлены." : "The server or database is unavailable. No results are simulated."}</p>}
      {context?.replaying && <p role="status">{ru ? "Replay: сохранение новых гипотез отключено." : "Replay: prospective capture disabled."}</p>}
      {readOnly && <p>{ru ? "История только для чтения. Новые гипотезы фиксируются в Charts." : "Read-only history. Record new hypotheses in Charts."} <a href="/veto-charts">{ru ? "Открыть Charts" : "Open Charts"}</a></p>}
      {message && <p role="status">{message}</p>}

      {state==="ready"&&review&&<section className="v120-memory-review" data-v120-memory-review
        data-v120-state={review.state}>
        <div className="v120-memory-review-head">
          <div><span>VETO / DECISION MEMORY EVIDENCE</span>
            <h4>{ru?"Результаты за последние 20 серверных записей":"Results across the latest 20 server records"}</h4></div>
          <span>{review.state==="EMPTY"?(ru?"Нет записей":"No records"):
            review.state==="PENDING"?(ru?"Ожидает исходов":"Pending outcomes"):
            (ru?"Описание":"Descriptive")}</span>
        </div>
        <div className="v120-memory-review-grid">
          <div><small>{ru?"Записей":"Receipts"}</small><strong>{review.receiptCount}</strong></div>
          <div><small>{ru?"Гипотез":"Hypotheses"}</small><strong>{review.hypothesisCount}</strong></div>
          <div><small>{ru?"Исход подтверждён":"Outcomes observed"}</small><strong>{review.assessedCount}</strong></div>
          <div><small>{ru?"Ожидают проверки":"Pending"}</small><strong>{review.pendingCount}</strong></div>
          <div><small>{ru?"Недостаточно данных":"Censored"}</small><strong>{review.censoredCount}</strong></div>
        </div>
        <details className="v120-memory-review-detail">
          <summary>{ru?"Что именно произошло с условиями?":"What happened to the conditions?"}</summary>
          <div><span>{ru?"Условие пробоя подтверждалось":"Directional triggers observed"}</span>
            <strong>{review.conditionalTriggerCount}</strong></div>
          <div><span>{ru?"Условие отменено (включая отмену после пробоя)":"Invalidated conditions (including post-trigger)"}</span>
            <strong>{review.invalidatedCount}</strong></div>
          <div><span>{ru?"Пробой не наступил":"Trigger not observed"}</span>
            <strong>{review.notTriggeredCount}</strong></div>
          <div><span>{ru?"Диапазон сохранился / нарушился":"Range held / broken"}</span>
            <strong>{review.rangeHeldCount} / {review.rangeBrokenCount}</strong></div>
        </details>
        <p>{ru
          ?"Это анализ только последней ограниченной выборки из 20 серверных записей. Исходы относятся к рыночным условиям, а не к сделкам. Ни точность прогнозов, ни прибыльность, ни независимая аттестация не подтверждены."
          :"Only the latest capped 20 server receipts are reviewed. Outcomes describe market conditions, not executed trades. No accuracy, profitability or independent attestation is established."}</p>
      </section>}
      {state === "ready" && records.length === 0 && <p>{ru ? "Серверных записей пока нет." : "No server receipts yet."}</p>}
      {libraryMode&&state==="ready"&&<section className="v11-library-index" aria-label={ru?"Поиск в библиотеке":"Library search"} data-veto-library-index>
        <div className="v11-library-controls">
          <label>{ru?"Поиск по рынку, ID, дате, исходу":"Search market, ID, date, outcome"}<input type="search" value={libraryQuery} maxLength={160} onChange={e=>{exportRevision.current++;setLibraryQuery(e.target.value);setSelectedPassport(null);setExportMessage("");}}/></label>
          <label>{ru?"Состояние":"Outcome status"}<select value={libraryFilter} onChange={e=>{const f=LIBRARY_FILTERS.find(v=>v===e.target.value);if(f){exportRevision.current++;setLibraryFilter(f);setSelectedPassport(null);setExportMessage("");}}}>{LIBRARY_FILTERS.map(f=><option key={f} value={f}>{ru?({ALL:"Все",PENDING:"Ожидают",ASSESSED:"Исход наблюдался",CENSORED:"Недостаточно данных"} as const)[f]:f}</option>)}</select></label>
          <button type="button" disabled={!selected?.length} onClick={()=>void exportIndex()}>{ru?"Экспорт выбранного индекса JSON":"Export filtered index JSON"}</button>
        </div>
        <p role="status">{selected===null?(ru?"Индекс не подтверждён.":"Index withheld."):(ru?"Показано: ":"Showing: ")+selected.length+" / "+records.length}</p>
        <p>{ru?"Индекс последних 20 серверных записей; не полная резервная копия. Паспорт доказательств открывается отдельно. Удаление серверных квитанций недоступно.":"Index of the latest 20 server receipts, not a full backup. Open the evidence passport separately. Server receipt deletion is unavailable."}</p>
        {exportMessage&&<p role="alert">{exportMessage}</p>}
      </section>}
      {state === "ready" && (selected??[]).map((r) => (
        <article className="v11-prospective-receipt" key={r.receipt_id}>
          <div className="v11-prospective-receipt-head">
            <strong>{r.symbol} · {r.timeframe}</strong>
            <time dateTime={r.recorded_at}>{displayTime(r.recorded_at)}</time>
          </div>
          <p>{ru ? "Наблюдаемая цена" : "Observed close"}: {r.observed_price}</p>
          <p>{ru ? "Условные гипотезы" : "Conditional hypotheses"}: {
            Array.isArray(r.hypotheses)
              ? r.hypotheses.map((h) => h.direction).join(" · ") : "—"
          }</p>
          <small>SHA-256: {r.receipt_sha256.slice(0, 16)}…</small>
          {((readOnly && ownerId) || (!readOnly && context && !context.replaying)) && <VetoDecisionAiHandoff symbol={r.symbol} ru={ru}/>}
          <button type="button" data-v122-open-passport
            onClick={()=>setSelectedPassport(prev=>prev===r.receipt_id?null:r.receipt_id)}
            aria-expanded={selectedPassport===r.receipt_id}>
            {selectedPassport===r.receipt_id?
              ru?"Скрыть паспорт":"Hide passport":
              ru?"Открыть паспорт доказательств":"Open evidence passport"}
          </button>
          {selectedPassport===r.receipt_id&&<Suspense fallback={<p role="status">
            {ru?"Загрузка паспорта…":"Loading evidence passport…"}</p>}>
            <VetoChartsV122EvidencePassport receiptId={r.receipt_id} ru={ru}/>
          </Suspense>}
          {Array.isArray(r.outcomes) && r.outcomes.length > 0 ? (
            <div className="v11-prospective-assessed">
              {r.outcomes.map((o) => (
                <p key={o.direction}>
                  {o.direction}: <strong>{explainOutcome(o.result, ru)}</strong>
                </p>
              ))}
              <small>{ru ? "Проверены условия, не доходность и не точность модели."
                : "Conditional outcomes, not returns or calibrated accuracy."}</small>
            </div>
          ) : (
            <>
              <small>{ru ? "Итог не оценён. Статистика точности недоступна."
                : "Outcome not assessed. No performance statistics."}</small>
              {!readOnly && <button type="button" disabled={!writeEnabled || busy} onClick={() => void assess(r.receipt_id)}>
                {ru ? "Проверить исход" : "Check outcome"}
              </button>}
            </>
          )}
        </article>
      ))}
    </section>
  );
}
