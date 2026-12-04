import {lazy,Suspense,useEffect,useState} from "react";
import type {Book,Archive,Kind} from "@/domain/veto-ai-hypothesis";
import type {SentinelSymbol} from "@/domain/veto-ai-sentinel";
import {prepareHypothesisWatch,classifyHypothesisArchive,type HypothesisWatchPreview} from "@/domain/veto-copilot-hypothesis-watch.mjs";
const SentinelPanel=lazy(()=>import("./sentinel-panel").then(m=>({default:m.SentinelPanel})));

export function HypothesisWatchBridge({book,symbol,archive,ru}:{book:Book;symbol:SentinelSymbol;archive:Archive|null;ru:boolean}){
 const [preview,setPreview]=useState<HypothesisWatchPreview|null>(null);
 const [confirmed,setConfirmed]=useState(false);
 const [now,setNow]=useState(()=>Date.now());
 const tr=(en:string,r:string)=>ru?r:en;
 useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[]);
 const available=prepareHypothesisWatch(book,symbol,"UP_FIRST",now).status==="PREVIEW_ONLY";
 function select(kind:Kind){const next=prepareHypothesisWatch(book,symbol,kind,Date.now());setPreview(next.status==="PREVIEW_ONLY"?next:null);setConfirmed(false);}
 const outcome=archive?classifyHypothesisArchive(book,archive):null;
 const label=(kind:string)=>kind==="UP_FIRST"?tr("First upside exit","Первый выход вверх"):kind==="DOWN_FIRST"?tr("First downside exit","Первый выход вниз"):tr("No exit in 24 hours","Нет выхода за 24 часа");
 return <section className="vcp-action-preview" data-veto-hypothesis-watch>
  <strong>{tr("Hypothesis Watch","Наблюдение гипотезы")}</strong>
  <small>{tr("Observe one directional scenario from this book's original evidence. Sentinel observes boundaries; only the canonical archive evaluates the three-scenario outcome.","Наблюдение одного направленного сценария от исходного доказательства книги. Sentinel проверяет границы; исход трёх сценариев определяет только исходный архив.")}</small>
  <small>{tr("Book","Книга")}: {book.id}</small>
  <small>{tr("Original evidence","Исходное доказательство")}: {book.evidenceId}</small>
  <small>{new Date(book.origin).toISOString()} → {new Date(book.expires).toISOString()}</small>
  <div className="vcp-mode-controls">
   <button type="button" disabled={!available||confirmed} onClick={()=>select("UP_FIRST")}>{label("UP_FIRST")}</button>
   <button type="button" disabled={!available||confirmed} onClick={()=>select("DOWN_FIRST")}>{label("DOWN_FIRST")}</button>
  </div>
  <small>{tr("NO_EXIT is archive-only; it cannot be represented by one Sentinel directional watch.","NO_EXIT проверяется только архивом; один направленный Sentinel не выражает этот сценарий.")}</small>
  {!available&&<p role="status">{tr("Original admission window unavailable or expired. Do not reanchor.","Исходное окно допуска недоступно или истекло. Перенос на другую свечу запрещён.")}</p>}
  {preview&&<div>
   <strong>{label(preview.scenario)}</strong>
   <small>{preview.intent.symbol} · Binance.US Spot 1H · 24 closes</small>
   <small>{tr("Confirm","Подтверждение")} {preview.intent.direction==="UP"?">":"<"} {preview.intent.confirmation} · {tr("Invalidate","Инвалидация")} {preview.intent.direction==="UP"?"<":">"} {preview.intent.invalidation}</small>
   <small>{tr("This is a local link, not stored book/watch provenance. No predictive skill or trading authority.","Связь локальная, а не сохранённая серверная привязка книги к наблюдению. Не доказательство прогноза и не торговое разрешение.")}</small>
   {!confirmed&&<button type="button" disabled={!available} onClick={()=>{if(prepareHypothesisWatch(book,symbol,preview.scenario,Date.now()).status==="PREVIEW_ONLY")setConfirmed(true);}}>{tr("Confirm boundary draft","Подтвердить черновик границ")}</button>}
   <button type="button" onClick={()=>{setPreview(null);setConfirmed(false);}}>{tr("Close draft (does not cancel submitted watches)","Закрыть черновик (не отменяет отправленные наблюдения)")}</button>
  </div>}
  {preview&&confirmed&&<Suspense fallback={<small>{tr("Loading Sentinel…","Загрузка Sentinel…")}</small>}><SentinelPanel key={preview.bookId+":"+preview.scenario} ru={ru} initialSymbol={symbol} preset={preview.intent} requiredAnchor={preview.requiredAnchor}/></Suspense>}
  {outcome&&<p role="status">{outcome==="DIFFERENT_BOOK"?tr("Latest archive is a different book; no outcome attributed to this book.","Последний архив относится к другой книге; исход этой книги не установлен."):outcome==="PENDING"?tr("Canonical outcome pending","Исход ещё не установлен"):outcome==="INCONCLUSIVE_GAP"?tr("Canonical outcome inconclusive: data gap","Исход не установлен: пропуск данных"):outcome==="UNAVAILABLE"?tr("Outcome unavailable","Исход недоступен"):tr("Canonical outcome: ","Исход книги: ")+label(outcome)}</p>}
 </section>;
}
