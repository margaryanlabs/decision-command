import {lazy,Suspense,useLayoutEffect,useState} from "react";
const MarketBriefPanel=lazy(()=>import("@/components/ai/market-brief-panel").then(m=>({default:m.MarketBriefPanel})));
const SentinelPanel=lazy(()=>import("@/components/ai/sentinel-panel").then(m=>({default:m.SentinelPanel})));
import {createWatchIntentReview,type WatchTicket,type WatchConfirmed,type WatchClarification} from "@/domain/veto-copilot-watch-intent.mjs";
import {SENTINEL_SYMBOLS,type SentinelSymbol} from "@/domain/veto-ai-sentinel";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";

const examples=["Watch BTC on Binance.US Spot 1h for 6 hours: close above 70000; cancel below 68000","Следи за BTC на Binance.US Spot 1h 6 часов: закрытие выше 70000; отмена ниже 68000"] as const;
const reasons:Record<WatchClarification["reason"],[string,string]>={
 FORMAT:["Use the full supported template. Other assets, sources, timeframes, additional clauses and touch conditions are not accepted.","Используйте полный поддерживаемый шаблон. Другие активы, источники, таймфреймы, дополнительные условия и касания не принимаются."],
 DIRECTION:["Cancellation must use the opposite strict comparison.","Отмена должна использовать противоположное строгое сравнение."],
 LEVELS:["Enter positive, correctly ordered numerical boundaries.","Укажите положительные числовые границы в правильном порядке."],
 DURATION:["Choose 1–24 whole hours.","Укажите от 1 до 24 целых часов."],
 CONTEXT:["The chart context is unavailable.","Контекст графика недоступен."]
};
export function VetoCopilotWatchIntent({projection,replaying,ru}:{projection:CopilotProjection;replaying:boolean;ru:boolean}){
 const [review]=useState(createWatchIntentReview);
 const [input,setInput]=useState("");
 const [ticket,setTicket]=useState<WatchTicket|null>(null);
 const [confirmed,setConfirmed]=useState<WatchConfirmed|null>(null);
 const [error,setError]=useState<WatchClarification["reason"]|null>(null);
 const [connect,setConnect]=useState(false);
 const [bookOpen,setBookOpen]=useState(false);
 const [bookAsset,setBookAsset]=useState<SentinelSymbol|null>(null);
 const [manage,setManage]=useState(false);
 const [manageAsset,setManageAsset]=useState<SentinelSymbol|null>(null);
 const tr=(en:string,r:string)=>ru?r:en;
 // Bind the review to the active slice, never silently turn chart venue into Sentinel venue.
 const scopeKey=!replaying&&projection.status==="READY_LOCAL"?projection.sliceKey:"";
 useLayoutEffect(()=>{review.cancel();setTicket(null);setConfirmed(null);setError(null);setConnect(false);setBookOpen(false);setBookAsset(null);setManage(false);setManageAsset(null);return()=>review.cancel();},[review,scopeKey]);
 const current=confirmed?.scopeKey===scopeKey?confirmed:null;
 const preview=ticket?.scopeKey===scopeKey?ticket:null;
 const intent=preview?.intent??current?.intent;
 function edit(s:string){review.cancel();setInput(s);setTicket(null);setConfirmed(null);setError(null);setConnect(false);}
 return <section className="vcp-action-preview" data-veto-copilot-watch-intent>
  <strong>{tr("Natural-language watch draft","Черновик наблюдения")}</strong>
  <small>{tr("Independent Binance.US Spot 1H only. No automatic chart-source conversion, a confirmed draft must be admitted by the existing server Sentinel. No push notifications.","Только независимый Binance.US Spot 1H. Источник графика не подменяется. Подтверждённый черновик должен пройти допуск существующего серверного Sentinel. Push-уведомлений нет.")}</small>
  {scopeKey&&<button type="button" aria-expanded={manage} onClick={()=>{setManage(v=>!v);setManageAsset(null);setBookOpen(false);setConnect(false);}}>{manage?tr("Close my watches","Закрыть наблюдения"):tr("Manage my server watches","Мои серверные наблюдения")}</button>}
  {scopeKey&&manage&&<div className="vcp-hypothesis-research"><small>{tr("Existing watches can be retrieved without their original local draft. Choose asset, refresh and cancel if needed. No creation here.","Существующие наблюдения доступны без исходного локального черновика. Выберите актив, обновите список и при необходимости отмените. Создание здесь недоступно.")}</small>{manageAsset===null?<div className="vcp-mode-controls">{SENTINEL_SYMBOLS.map(asset=><button type="button" key={asset} onClick={()=>setManageAsset(asset)}>{asset}</button>)}</div>:<Suspense fallback={null}><SentinelPanel key={"manage:"+manageAsset} ru={ru} initialSymbol={manageAsset} managementOnly/></Suspense>}</div>}
  {scopeKey&&<button type="button" aria-expanded={bookOpen} onClick={()=>{setBookOpen(o=>!o);setBookAsset(null);setManage(false);setConnect(false);}}>{bookOpen?tr("Close hypothesis research","Закрыть исследование гипотез"):tr("Open hypothesis research","Открыть исследование гипотез")}</button>}
  {scopeKey&&bookOpen&&<div className="vcp-hypothesis-research"><small>{tr("Independent Binance.US research; choose asset explicitly. No current chart context is sent.","Независимое исследование Binance.US; выберите актив явно. Контекст текущего графика не передаётся.")}</small>{bookAsset===null?<div className="vcp-mode-controls">{SENTINEL_SYMBOLS.map(asset=><button type="button" key={asset} onClick={()=>setBookAsset(asset)}>{asset}</button>)}</div>:<Suspense fallback={null}><MarketBriefPanel key={bookAsset} ru={ru} initialSymbol={bookAsset} copilotWatch/></Suspense>}</div>}
  {!scopeKey?<small role="status">{tr("Unavailable in Replay or unverified chart context.","Недоступно в Replay или при непроверенном контексте.")}</small>:<>
   <label>{tr("Watch instruction","Условие наблюдения")}<textarea rows={3} maxLength={300} value={input} onChange={e=>edit(e.target.value)} placeholder={examples[ru?1:0]}/></label>
   <small>{tr("Supported template (illustrative prices, not live quotes):","Поддерживаемый шаблон (пример цен, не текущие котировки):")} {examples[ru?1:0]}</small>
   <button type="button" onClick={()=>edit(examples[ru?1:0])}>{tr("Use example template","Вставить шаблон")}</button>
   <button type="button" disabled={!input.trim()} onClick={()=>{const result=review.propose(input,scopeKey);setConfirmed(null);setConnect(false);if(result.status==="DRAFT_ONLY"){setTicket(result);setError(null);}else{setTicket(null);setError(result.reason);}}}>{tr("Preview conditions","Проверить условия")}</button>
   {error&&<p role="status">{reasons[error][ru?1:0]}</p>}
   {intent&&<div role="group" aria-label={tr("Formalized conditions","Формализованные условия")}>
    <strong>{intent.symbol} · Binance.US Spot · 1H</strong>
    <small>{tr("Confirmation on closed candle: ","Подтверждение по закрытию свечи: ")}{intent.direction==="UP"?">":"<"} {intent.confirmation}</small>
    <small>{tr("Invalidation: ","Отмена: ")}{intent.direction==="UP"?"<":">"} {intent.invalidation}</small>
    <small>{intent.hours} {tr("hours from future server anchor","ч. от будущей серверной опорной свечи")}</small>
    <small>{tr("Fresh authenticated server anchor required before creation. No price or permission validation has been performed yet.","Перед созданием требуется свежая серверная опорная свеча и авторизация. Цена и разрешения пока не проверены.")}</small>
    {preview&&<button type="button" onClick={()=>{setConfirmed(review.confirm(preview,scopeKey));setTicket(null);}}>{tr("Confirm draft only","Подтвердить только черновик")}</button>}
    {current&&<><p role="status">{tr("Local draft confirmed. NOT monitoring until the server admits a watch.","Локальный черновик подтверждён. Наблюдение не запущено до серверного допуска.")}</p>{!connect&&<button type="button" onClick={()=>{setConnect(true);setManage(false);setBookOpen(false);}}>{tr("Open server Sentinel","Открыть серверный Sentinel")}</button>}</>}
    <button type="button" onClick={()=>{review.cancel();setTicket(null);setConfirmed(null);setConnect(false);}}>{tr("Discard draft","Удалить черновик")}</button>
   </div>}
   {current&&connect&&<Suspense fallback={<small role="status">{tr("Loading Sentinel…","Загрузка Sentinel…")}</small>}><SentinelPanel key={current.scopeKey+":"+JSON.stringify(current.intent)} ru={ru} initialSymbol={current.intent.symbol} preset={current.intent}/></Suspense>}
  </>}
 </section>;
}
