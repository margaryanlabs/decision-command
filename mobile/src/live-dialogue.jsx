import React,{useEffect,useId,useRef,useState} from "react";
import {ArrowUp,History,Plus,ChevronDown,ShieldCheck,BookOpen,WifiOff} from "lucide-react";
import {decodeReply,decodeConversationList,decodeConversation,answerParagraphs,marketRange,verifiedCandles,followupSuggestions} from "./shared/veto-ai-dialogue.ts";
import {projectReceivedCryptoResearch} from "./shared/veto-crypto-research.ts";
import {ResearchVisuals} from "./research-visuals.tsx";
import {VerifiedCandleChart} from "./verified-candle-chart.tsx";
import {SignatureCore,VetoMark} from "./signature-core.jsx";
import {evidenceRows,signatureState,dialogueFailure} from "./dialogue-presentation.mjs";
const assets=["BTCUSDT","ETHUSDT","SOLUSDT"];
const labels={
 en:{market:"Market",challenge:"Challenge",macro:"Macro",memory:"Memory",sentinel:"Observer",microstructure:"Microstructure",observed:"Recorded observation",historical:"Historical / stale",unavailable:"Unavailable",unknown:"Unrecognized status"},
 ru:{market:"Рынок",challenge:"Проверка",macro:"Макро",memory:"Память",sentinel:"Наблюдение",microstructure:"Микроструктура",observed:"Наблюдение записано",historical:"Исторические / устаревшие",unavailable:"Недоступно",unknown:"Неизвестный статус"}
};
function Answer({turn,ru,onFollowup}){
 const reply=turn.reply,t=(en,r)=>ru?r:en,d=labels[ru?"ru":"en"],id=useId();
 const [expanded,setExpanded]=useState(false),[focus,setFocus]=useState(null);
 const evidenceRef=useRef(null),rows=evidenceRows(reply),range=marketRange(reply);
 const market=reply.evidence.find(e=>e.tool==="market")?.payload;
 const chart=market?.context?.instrument===turn.asset&&market?.context?.venue==="binance_us"&&market?.context?.market_type==="spot"&&market?.context?.timeframe==="1h"&&market?.context?.quote==="USDT"&&verifiedCandles(reply);
 function reveal(n){setExpanded(true);setFocus(n);requestAnimationFrame(()=>evidenceRef.current?.scrollIntoView({block:"nearest",behavior:"auto"}))}
 return <div className="ai-answer signature-answer">
 <div className="answer-heading"><span className="answer-mark"><VetoMark/></span><div><strong>VETO AI</strong><small>{reply.mode==="LLM_ROUTED"?t("Model-assisted","С участием модели"):reply.mode==="RULE_BASED_FALLBACK"?t("Rule-based fallback","Резервный алгоритм"):t("Rule-based","Алгоритмический ответ")}</small></div></div>
 <div className="answer-paragraphs">{answerParagraphs(reply).map((paragraph,i)=><p className="answer-text" key={i}>{paragraph.map((part,k)=>part.source===null?<React.Fragment key={k}>{part.text}</React.Fragment>:<button key={k} type="button" className="evidence-citation" aria-label={t("Show evidence ","Показать доказательство ")+part.source} onClick={()=>reveal(part.source)}>{part.source}</button>)}</p>)}</div>
 {chart?<VerifiedCandleChart reply={reply} asset={turn.asset} ru={ru} archived={!!turn.archived}/>:range&&<div className="market-range"><small>{t("Observed 24h range","Наблюдаемый диапазон 24ч")} · {new Date(range.observedMs).toISOString()} {turn.archived||range.stale?t("Historical","Исторический"):""}</small><strong>{range.low} — {range.high}</strong><small>{t("Close","Закрытие")}: {range.close}</small></div>}
 <ResearchVisuals reply={reply} asset={turn.asset} ru={ru} archived={!!turn.archived}/>
 {!turn.archived&&turn.financialReference&&<div className="research-coverage" data-veto-v3-financial-reference>
  <strong>{t("Financial evidence context","Контекст финансовых доказательств")}</strong>
  <small>Binance.US Spot · 1H · {t("Closed observation","Закрытое наблюдение")}</small>
  <small>{t("Observation: ","Наблюдение: ")}{new Date(turn.financialReference.context.observation.observedMs).toISOString()}</small>
  <small>{t("Available: ","Доступно: ")}{new Date(turn.financialReference.context.observation.availableMs).toISOString()}</small>
  <small>{t("Server-reported receipt at response time. Not live price or independently verified source.","Запись сервера на момент ответа. Не текущая цена и не независимая проверка источника.")}</small>
 </div>}
 {reply.research&&<div className="research-coverage"><strong>{t("Research coverage","Охват исследования")}</strong><small>{reply.research.observed}/4 {t("observed sections","раздела с наблюдениями")} · {reply.research.historical} {t("historical","исторических")} · {reply.research.unavailable} {t("unavailable","недоступных")}</small></div>}
 <button type="button" className="evidence-reveal" aria-expanded={expanded} aria-controls={id} onClick={()=>{setExpanded(v=>!v);setFocus(null)}}><ShieldCheck size={18}/><span>{t("Evidence","Доказательства")} · {rows.length}</span><ChevronDown size={17}/></button>
 <div ref={evidenceRef} id={id} hidden={!expanded} className="evidence-list">{rows.map(e=><div className="evidence-receipt" key={e.tool+":"+(e.id??"none")} data-highlighted={focus!==null&&focus===e.number}><div><strong>{e.number!==null?"["+e.number+"] ":""}{d[e.tool]??e.tool}</strong><span data-evidence-state={e.state}>{d[e.state]}</span></div>{e.observed!==null&&<small>{new Date(e.observed).toISOString()}</small>}{e.id&&<details><summary>{t("Receipt ID","ID записи")}</summary><code>{e.id}</code></details>}</div>)}</div>
 {onFollowup&&<div className="ai-followups">{followupSuggestions(reply,ru?"ru":"en").map(q=><button type="button" className="eye-watch" key={q} onClick={()=>onFollowup(q,turn.asset)}>{q}</button>)}</div>}
 <small className="answer-authority">{t("Research receipt · WAIT · No execution authority","Исследование · WAIT · Без права исполнения")}</small>
 </div>
}
export function LiveDialogue({identity,ru,asset,onAsset,onSnapshot,contextCard,seed,online=true}){
 const t=(en,r)=>ru?r:en;
 const [question,setQuestion]=useState(""),[turns,setTurns]=useState([]),[consent,setConsent]=useState(false),[conversation,setConversation]=useState(null),[operation,setOperation]=useState(null),[error,setError]=useState(""),[history,setHistory]=useState(null),[confirm,setConfirm]=useState(null),[archiveUncertain,setArchiveUncertain]=useState(false),[completed,setCompleted]=useState(false),[pending,setPending]=useState(null);
 const busy=!!operation,lock=useRef(false),appliedSeed=useRef(null),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useEffect(()=>{if(!seed||seed.id===appliedSeed.current||busy||seed.symbol!==asset)return;appliedSeed.current=seed.id;setQuestion(seed.question.slice(0,1600));setCompleted(false)},[seed,asset,busy]);
 const state=signatureState({operation,completed,error,online});
 const errors={
  "signed-out":t("Your session expired. Sign in again.","Сессия истекла. Войдите снова."),
  restricted:t("AI access is not authorized.","Доступ к AI не разрешён."),
  limited:t("Request limit reached. Try again later.","Лимит запросов исчерпан. Повторите позже."),
  busy:t("Another request is in progress.","Другой запрос уже выполняется."),
  superseded:t("Request is no longer current.","Запрос больше не актуален."),
  unavailable:t("Server unavailable or request failed.","Сервер недоступен или запрос не выполнен."),
  "invalid-receipt":t("The response receipt could not be validated.","Не удалось проверить запись ответа.")
 };
 async function work(name,fn){if(lock.current||!online)return;lock.current=true;setOperation(name);setError("");setCompleted(false);try{await fn();if(mounted.current&&name==="ask")setCompleted(true)}catch(e){if(mounted.current)setError(dialogueFailure(e?.message))}finally{lock.current=false;if(mounted.current){setOperation(null);setPending(null)}}}
 async function post(action,payload){const result=await identity.aiRequest(action,payload);if(!mounted.current||!identity.isCurrentSession())throw Error("superseded");if(result.state!=="received")throw Error(result.state);return result.data}
 async function ask(event){event.preventDefault();if(lock.current||!online||question.trim().length<3||question.length>1600||(consent&&(turns.length>=20||archiveUncertain)))return;
 const q=question.trim(),symbol=asset,locale=ru?"ru":"en",persistent=consent;
 await work("ask",async()=>{const id=persistent?(conversation??crypto.randomUUID()):null;
 setPending({question:q,asset:symbol});
 if(id){setConversation(id);setArchiveUncertain(true)}
 const data=await post(persistent?"dialogue_ask":"contextual_ask",persistent?{conversation_id:id,request_id:crypto.randomUUID(),symbol,locale,question:q,include_previous:turns.length>0,consent_to_store:true}:{symbol,locale,question:q,external_planner:false});
 const reply=decodeReply(data,symbol);if(!reply)throw Error("invalid-receipt");setArchiveUncertain(false);onSnapshot(symbol,reply,false);
 const financialReference=projectReceivedCryptoResearch(data,symbol,Date.now());
 setTurns(old=>[...old.slice(-19),{id:crypto.randomUUID(),question:q,asset:symbol,reply,financialReference}]);setQuestion("");
 })}
 async function list(){await work("list",async()=>{const data=decodeConversationList(await post("dialogue_list",{}));if(!data)throw Error("invalid-receipt");setHistory(data);setConfirm(null)})}
 async function open(id){await work("read",async()=>{const data=decodeConversation(await post("dialogue_read",{conversation_id:id}),id);if(!data)throw Error("invalid-receipt");setTurns(data);setConversation(id);setConsent(true);setQuestion("");setHistory(null);setArchiveUncertain(false);if(data.length){onAsset(data.at(-1).asset);for(const turn of data)if(turn.reply)onSnapshot(turn.asset,turn.reply,true)}})}
 async function remove(id){await work("delete",async()=>{const data=await post("dialogue_delete",{conversation_id:id});if(data?.deleted!==true||data?.conversation_id!==id)throw Error("invalid-receipt");if(conversation===id){setConversation(null);setTurns([]);setArchiveUncertain(false);setConsent(false)}setHistory(old=>old?.filter(x=>x.id!==id)??null);setConfirm(null)})}
 function reset(){if(lock.current)return;setTurns([]);setQuestion("");setConversation(null);setConsent(false);setHistory(null);setConfirm(null);setError("");setArchiveUncertain(false);setCompleted(false)}
 return <section className="live-dialogue"><div className="workspace-bar dialogue-toolbar"><span className="eyebrow">VETO AI</span><div className="controls"><button type="button" className="icon-button" aria-label={t("New dialogue","Новый диалог")} disabled={busy} onClick={reset}><Plus size={20}/></button><button type="button" className="icon-button" aria-label={t("History","История")} disabled={busy||!online} onClick={list}><History size={20}/></button></div></div>{contextCard}
 {history!==null?<div className="dialogue-history"><div className="history-head"><h2>{t("Conversations","Диалоги")}</h2><button disabled={busy} onClick={()=>setHistory(null)}>{t("Close","Закрыть")}</button></div>{history.length===0&&<p>{t("No saved conversations","Нет сохранённых диалогов")}</p>}{history.map(d=><div className="draft-row" key={d.id}><button className="draft-open" disabled={busy||!online} onClick={()=>open(d.id)}>{new Date(d.updatedAt).toLocaleString(ru?"ru":"en")} · {d.count}</button>{confirm===d.id?<button disabled={busy||!online} onClick={()=>remove(d.id)}>{t("Confirm delete","Подтвердить удаление")}</button>:<button disabled={busy} onClick={()=>setConfirm(d.id)}>{t("Delete","Удалить")}</button>}</div>)}</div>:<>
 {!turns.length&&!pending&&<div className="dialogue-welcome"><SignatureCore state={state} ru={ru}/><h1>{t("What are we researching?","Что исследуем сегодня?")}</h1><p>{t("Explore markets. Challenge assumptions. Examine evidence.","Исследуйте рынки. Проверяйте гипотезы. Изучайте доказательства.")}</p></div>}
 <div className="dialogue-stream">{turns.map((turn,i)=><article className="dialogue-turn" key={turn.archived?"archive:"+turn.id:"local:"+(turn.id??i)}><div className="user-question"><small>{turn.asset}</small><p>{turn.question}</p></div>{turn.reply?<Answer turn={turn} ru={ru} onFollowup={!busy&&i===turns.length-1?(q,symbol)=>{onAsset(symbol);setQuestion(q);setCompleted(false)}:undefined}/>:<p className="privacy-note">{t("No completed validated answer","Нет завершённого проверенного ответа")}</p>}</article>)}{pending&&<article className="dialogue-turn"><div className="user-question"><small>{pending.asset}</small><p>{pending.question}</p></div><SignatureCore state="waiting" ru={ru}/></article>}{!pending&&!!turns.length&&<SignatureCore state={state} ru={ru}/>}</div>
 <form className="composer live-composer" onSubmit={ask}><div className="composer-market"><label>{t("Instrument","Инструмент")} <select disabled={busy} value={asset} onChange={e=>onAsset(e.target.value)}>{assets.map(a=><option key={a}>{a}</option>)}</select></label><small>Binance.US Spot · 1h</small></div><label className="question"><span className="sr-only">{t("Question","Вопрос")}</span><textarea disabled={busy} value={question} maxLength={1600} placeholder={t("Ask VETO anything about this market…","Спросите VETO об этом рынке…")} onChange={e=>{setQuestion(e.target.value);setCompleted(false)}}/></label><div className="composer-foot"><label className="archive-option"><input type="checkbox" checked={consent} disabled={busy||turns.length>0||!!conversation} onChange={e=>setConsent(e.target.checked)}/><BookOpen size={16}/>{t("Save dialogue","Сохранять диалог")}</label><button type="submit" className="primary send-question" aria-label={t("Ask VETO","Спросить VETO")} disabled={!online||busy||question.trim().length<3||(consent&&(turns.length>=20||archiveUncertain))}><ArrowUp size={20}/></button></div></form></>}
 {operation&&operation!=="ask"&&<p role="status">{t("Working with dialogue history…","Работа с историей диалогов…")}</p>}
 {!online&&<p className="privacy-note"><WifiOff size={14}/> {t("Connection unavailable","Нет подключения")}</p>}{archiveUncertain&&<p role="status">{t("Archive result uncertain. Reopen the saved conversation or start a new one before sending again.","Результат сохранения неизвестен. Откройте сохранённый диалог или начните новый перед повторной отправкой.")}</p>}{error&&<p role="alert">{errors[error]??errors.unavailable}</p>}<details className="dialogue-privacy"><summary>{t("Research & privacy","Исследование и приватность")}</summary><p className="privacy-note">{t("Research only. No execution authority. Dialogues without consent are not sent to the conversation archive. The server determines the actual observation interval.","Только исследование. Без полномочий исполнения. Диалоги без согласия не отправляются в архив. Фактический интервал наблюдения определяет сервер.")}</p></details></section>
}
