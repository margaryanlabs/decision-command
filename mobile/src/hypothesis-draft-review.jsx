import {canonicalHypothesis} from "./canonical-hypothesis.mjs";
import {useState} from "react";
import {prepareLocalHypothesisDraft} from "./hypothesis-watch-draft.mjs";
export function HypothesisDraftReview({market,challenge,scenario,asset,ru,archived}){
 const [draft,setDraft]=useState(null);
 const tr=(en,r)=>ru?r:en;
 const fmt=v=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:12}).format(v);
 const book=canonicalHypothesis(market,challenge,scenario,asset,Date.now());
 const choose=direction=>setDraft(prepareLocalHypothesisDraft({market,challenge,scenario,asset,archived,direction,now:Date.now()}));
 return <section className="vai-research-card" data-hypothesis-watch="local-only">
  <div className="vai-overview-head"><h3>Hypothesis Watch</h3><span className="vai-wait-label">WAIT</span></div>
  <p>{tr("Review the original closed-candle boundaries. Server monitoring and archive retrieval are not enabled.","Проверьте исходные границы закрытой свечи. Серверное наблюдение и получение архива не включены.")}</p>
  {book?<details><summary>{tr("Canonical book · three unproven scenarios","Каноническая книга · три недоказанных сценария")}</summary><p>UP_FIRST · {tr("Close above","Закрытие выше")} {fmt(book.high)} USDT</p><p>DOWN_FIRST · {tr("Close below","Закрытие ниже")} {fmt(book.low)} USDT</p><p>NO_EXIT · {tr("All 24 closes inside inclusive range","Все 24 закрытия внутри диапазона включительно")}</p><small>{tr("Published","Опубликовано")}: {new Date(book.published).toISOString()}</small><small>{tr("Expires","Истекает")}: {new Date(book.expires).toISOString()}</small><code>{book.id}</code><small>{tr("Server-reported book, not an independently verified forecast.","Книга по данным сервера, не независимо проверенный прогноз.")}</small></details>:<small>{tr("Canonical book not available in this reply.","Каноническая книга недоступна в этом ответе.")}</small>}
  <small>{asset} · Binance.US Spot · 1h</small>
  <div className="pcc-actions"><button type="button" className="eye-watch" disabled={archived||!market||!challenge} onClick={()=>choose("UP")}>{tr("Review upside","Проверить выход вверх")}</button><button type="button" className="eye-watch" disabled={archived||!market||!challenge} onClick={()=>choose("DOWN")}>{tr("Review downside","Проверить выход вниз")}</button></div>
  {draft?.status==="BLOCKED"&&<p role="status">{draft.reason==="ANCHOR_EXPIRED"?tr("Original admission window unavailable or expired. No reanchoring.","Исходное окно допуска недоступно или истекло. Перенос на новую свечу запрещён."):tr("Matching fresh evidence and valid boundaries required.","Нужны согласованные свежие доказательства и допустимые границы.")}</p>}
  {draft?.status==="LOCAL_DRAFT_ONLY"&&<div role="status">
   <strong>{tr("Local draft · not monitoring","Локальный черновик · наблюдение не запущено")}</strong>
   <div className="vai-level-row"><span>{tr("Confirmation","Подтверждение")}</span><strong>{draft.direction==="UP"?">":"<"} {fmt(draft.confirmation)} USDT</strong></div>
   <div className="vai-level-row"><span>{tr("Invalidation","Инвалидация")}</span><strong>{draft.direction==="UP"?"<":">"} {fmt(draft.invalidation)} USDT</strong></div>
   <small>{tr("Original close","Исходное закрытие")}: {new Date(draft.origin).toISOString()}</small><small>{tr("Original admission deadline","Исходный срок допуска")}: {new Date(draft.deadline).toISOString()}</small><small>{tr("Scenario horizon","Горизонт сценария")}: {new Date(draft.expires).toISOString()}</small>
   <details><summary>{tr("Source evidence","Исходные доказательства")}</summary><code>{draft.evidenceId}</code><code>{draft.artifactId}</code></details>
   <button type="button" className="eye-watch" onClick={()=>setDraft(null)}>{tr("Clear draft","Очистить черновик")}</button>
  </div>}
  <small>{tr("No alert, background monitoring, archive result or trading authority. NO_EXIT requires the canonical archive.","Без уведомлений, фонового наблюдения, архивного результата и торговых полномочий. NO_EXIT требует канонического архива.")}</small>
 </section>;
}
