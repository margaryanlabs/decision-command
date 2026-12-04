import {aiAccessMessage} from "./identity.mjs";
import {DialogueTimeMachine} from "./dialogue-time-machine.jsx";
import {LivingAnalysis} from "./living-analysis.jsx";
import {compareDialogueObservations} from "./living-analysis.mjs";
import React,{useEffect,useId,useRef,useState} from "react";
import {ArrowUp,ArrowDown,ArrowUpRight,History,Plus,ChevronDown,ShieldCheck,BookOpen,WifiOff,LockKeyhole,Square,Bookmark,X} from "lucide-react";
import {dialogueContext} from "./dialogue-context.mjs";
import {useDeviceVoice} from "./use-device-voice.jsx";
import {useAttachmentIntake} from "./use-attachment-intake.jsx";
import {AttachmentIntake} from "./attachment-intake.jsx";
import {Mic,Volume2,Paperclip,Maximize2,Minimize2} from "lucide-react";
import {attachmentPanelVisible,voiceNoticeVisible} from "./composer-presentation.mjs";
import {ASSET_CATALOG} from "@/domain/asset-catalog";
import {researchInstrument} from "@/domain/veto-global-instrument-registry";
const researchRegistry=ASSET_CATALOG.flatMap(a=>{const i=researchInstrument(a);return i?[i]:[]});
import {decodeFinancialPlan} from "./financial-plan.mjs";
import {FinancialPlanPanel} from "./financial-plan-panel.jsx";
import {AnswerBody} from "./answer-body.jsx";
import {canSubmitResearch,researchSuggestions} from "./ai-workspace-state.mjs";
import {prioritizedQuestions} from "./personal-experience.mjs";
import {ReturnExperience} from "./return-experience.jsx";
import {NativeHome} from "./native-home.jsx";
import {independentNativeAvailable} from "./native-home.mjs";
import "./native-home.css";
import {decodeReply,decodeConversationList,decodeConversation,researchQuestion,prepareQuestion,previousDialogueTurn,marketRange,verifiedCandles,followupSuggestions} from "./shared/veto-ai-dialogue.ts";
import {projectReceivedCryptoResearch} from "./shared/veto-crypto-research.ts";
import {ResearchVisuals} from "./research-visuals.tsx";
import {FinancialReceipt} from "./financial-receipt.jsx";
import {VerifiedCandleChart} from "./verified-candle-chart.tsx";
import {SignatureCore,VetoMark} from "./signature-core.jsx";
import {evidenceRows,signatureState,dialogueFailure,answerOriginLabel} from "./dialogue-presentation.mjs";
import {evidenceInspector,evidenceFilters} from "./evidence-inspector.mjs";
import {evidenceTargetIndex,animateReceivedAnswer,followsLatest} from "./signature-motion.mjs";
import {handoffDisposition} from "./copilot-handoff.mjs";
import {restoreArchiveState,continuationRequest} from "./research-continuity.mjs";
import {dialogueHeight} from "./dialogue-height.mjs";
import {MobileIntelligencePreview} from "./mobile-intelligence-preview.jsx";
const assets=["BTCUSDT","ETHUSDT","SOLUSDT"];
const labels={
 en:{market:"Market",challenge:"Challenge",macro:"Macro",memory:"Memory",sentinel:"Observer",microstructure:"Microstructure",observed:"Recorded observation",historical:"Historical / stale",unavailable:"Unavailable",unknown:"Unrecognized status"},
 ru:{market:"Рынок",challenge:"Проверка",macro:"Макро",memory:"Память",sentinel:"Наблюдение",microstructure:"Микроструктура",observed:"Наблюдение записано",historical:"Исторические / устаревшие",unavailable:"Недоступно",unknown:"Неизвестный статус"}
};
function Answer({turn,ru,onFollowup,voice,voiceEnabled,voiceBusy,comparison}){
 const reply=turn.reply,t=(en,r)=>ru?r:en,d=labels[ru?"ru":"en"],id=useId();
 const [expanded,setExpanded]=useState(false),[focus,setFocus]=useState(null),[copyState,setCopyState]=useState("idle"),[evidenceFilter,setEvidenceFilter]=useState("all");
 const evidenceRef=useRef(null),evidenceToggle=useRef(null),focusFrame=useRef(null),rows=evidenceRows(reply),range=marketRange(reply);
 const targetIndex=evidenceTargetIndex(rows,focus);
 const inspector=evidenceInspector(rows,evidenceFilter);
 const filterLabel=state=>state==="all"?t("All records","Все записи"):d[state];
 useEffect(()=>()=>{if(focusFrame.current!==null)cancelAnimationFrame(focusFrame.current)},[]);
 const market=reply.evidence.find(e=>e.tool==="market")?.payload;
 const chart=market?.context?.instrument===turn.asset&&market?.context?.venue==="binance_us"&&market?.context?.market_type==="spot"&&market?.context?.timeframe==="1h"&&market?.context?.quote==="USDT"&&verifiedCandles(reply);
 function cancelEvidenceFocus(){if(focusFrame.current!==null){cancelAnimationFrame(focusFrame.current);focusFrame.current=null}}
 function reveal(n){const index=evidenceTargetIndex(rows,n);if(index<0)return;cancelEvidenceFocus();setEvidenceFilter("all");setExpanded(true);setFocus(n);focusFrame.current=requestAnimationFrame(()=>{focusFrame.current=null;const target=evidenceRef.current?.querySelector(`[data-evidence-index="${index}"]`);if(target&&!evidenceRef.current.hidden){target.focus({preventScroll:true});target.scrollIntoView({block:"nearest",behavior:"auto"})}})}
 function closeEvidence(restoreFocus=false){cancelEvidenceFocus();setExpanded(false);setFocus(null);setEvidenceFilter("all");if(restoreFocus)evidenceToggle.current?.focus({preventScroll:true})}
 return <div className="ai-answer signature-answer">
 <div className="answer-heading"><span className="answer-mark"><VetoMark/></span><div><strong>VETO AI</strong></div></div>
 <AnswerBody reply={reply} ru={ru} onEvidence={reveal}/>
 {chart?<VerifiedCandleChart reply={reply} asset={turn.asset} ru={ru} archived={!!turn.archived}/>:range&&<div className="market-range"><small>{t("Observed 24h range","Наблюдаемый диапазон 24ч")} · {new Date(range.observedMs).toISOString()} {turn.archived||range.stale?t("Historical","Исторический"):""}</small><strong>{range.low} — {range.high}</strong><small>{t("Close","Закрытие")}: {range.close}</small></div>}
 <LivingAnalysis comparison={comparison} ru={ru}/>
 <ResearchVisuals reply={reply} asset={turn.asset} ru={ru} archived={!!turn.archived}/>
 {!turn.archived&&<FinancialReceipt reference={turn.financialReference} asset={turn.asset} reply={reply} ru={ru}/>}
 {reply.research&&<div className="research-coverage"><strong>{t("Research coverage","Охват исследования")}</strong><small>{reply.research.observed}/4 {t("observed sections","раздела с наблюдениями")} · {reply.research.historical} {t("historical","исторических")} · {reply.research.unavailable} {t("unavailable","недоступных")}</small></div>}
 <button ref={evidenceToggle} type="button" className="evidence-reveal" aria-expanded={expanded} aria-controls={id} onClick={()=>{if(expanded)closeEvidence();else{setFocus(null);setExpanded(true)}}}><ShieldCheck size={18}/><span>{t("Evidence inspector","Проверка доказательств")} · {inspector.counts.all}</span><ChevronDown size={17}/></button>
 <div ref={evidenceRef} id={id} hidden={!expanded} className="evidence-list" onKeyDown={event=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();closeEvidence(true)}}}><div className="evidence-inspector-head"><small data-answer-provenance="true">{t("Processing","Обработка")}: {answerOriginLabel(reply.mode,ru)}</small><div className="evidence-status-grid">{evidenceFilters.slice(1).map(key=><div key={key}><small>{filterLabel(key)}</small><strong data-evidence-state={key}>{inspector.counts[key]}</strong></div>)}</div><small>{t("Counts are displayed records, not independent sources or verified claims.","Количество отображаемых записей, а не независимых источников или проверенных утверждений.")}</small>{turn.archived&&<small>{t("Archived research · not refreshed","Архивное исследование · без обновления")}</small>}<label>{t("Filter records","Фильтр записей")}<select value={inspector.selected} onChange={event=>{cancelEvidenceFocus();setFocus(null);setEvidenceFilter(event.target.value)}}>{evidenceFilters.map(key=><option key={key} value={key}>{filterLabel(key)} · {inspector.counts[key]}</option>)}</select></label></div>{inspector.entries.length===0&&<p className="privacy-note">{t("No records in this category","Нет записей в этой категории")}</p>}{inspector.entries.map(({row:e,index:i,state:rowState})=><div className="evidence-receipt" key={e.tool+":"+(e.id??"none")+":"+i} data-highlighted={targetIndex===i} data-evidence-index={i} data-evidence-number={e.number??undefined} tabIndex={-1}><div><strong>{e.number!==null?"["+e.number+"] ":""}{d[e.tool]??e.tool}</strong><span data-evidence-state={rowState}>{d[rowState]}</span></div>{e.observed!==null&&<small>{new Date(e.observed).toISOString()}</small>}{e.id?<details><summary>{t("Receipt ID","ID записи")}</summary><code>{e.id}</code></details>:<small>{t("No receipt ID supplied","ID записи не предоставлен")}</small>}</div>)}</div>
 {onFollowup&&<div className="ai-followups">{followupSuggestions(reply,ru?"ru":"en").map(q=><button type="button" className="eye-watch" key={q} onClick={()=>onFollowup(q,turn.asset)}>{q}</button>)}</div>}
 <div className="answer-actions">{voiceEnabled&&<button type="button" disabled={voiceBusy} onClick={()=>voice.status.id===turn.id?voice.stop():voice.speak(turn.id,reply.answer,turn.locale??(ru?"ru":"en"))}><Volume2 size={14}/>{voice.status.id===turn.id?t("Stop audio","Остановить звук"):t("Read aloud","Озвучить")}</button>}<button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(reply.answer);setCopyState("copied")}catch{setCopyState("failed")}}}>{copyState==="copied"?t("Copied","Скопировано"):t("Copy answer","Копировать ответ")}</button>{copyState==="failed"&&<small role="status">{t("Copy unavailable","Копирование недоступно")}</small>}</div><small className="answer-authority">{t("Research receipt · WAIT · No execution authority","Исследование · WAIT · Без права исполнения")}</small>
 </div>
}
export function LiveDialogue({identity,ru,asset,requestedAsset=null,onClearAsset,onResetContext,onAsset,onResultAsset,onSnapshot,onOpenResearch,contextCard,seed,validateSeed,onSeedApplied,online=true,admission="preview-disabled",active=true,onIdentity,localTools,preferences=null,returnSummary=null,onReturnActivity,onValidatedHistory}){
 const t=(en,r)=>ru?r:en;
 const [question,setQuestion]=useState(""),[turns,setTurns]=useState([]),[consent,setConsent]=useState(false),[conversation,setConversation]=useState(null),[operation,setOperation]=useState(null),[error,setError]=useState(""),[history,setHistory]=useState(null),[confirm,setConfirm]=useState(null),[archiveUncertain,setArchiveUncertain]=useState(false),[completed,setCompleted]=useState(false),[pending,setPending]=useState(null);
 const [planResult,setPlanResult]=useState(null);
 const [receivedId,setReceivedId]=useState(null),[awayFromLatest,setAwayFromLatest]=useState(false);
 useEffect(()=>{if(!receivedId)return;if(!active){setReceivedId(null);return}const timer=setTimeout(()=>setReceivedId(null),360);return()=>clearTimeout(timer)},[receivedId,active]);
 const authorized=admission==="authorized";
 const planEnabled=import.meta.env.VITE_MOBILE_FINANCIAL_PLAN_ENABLED==="true";
 const busy=!!operation,lock=useRef(false),appliedSeed=useRef(null),mounted=useRef(true),askController=useRef(null);
 const workspaceRef=useRef(null),bodyRef=useRef(null),inputRef=useRef(null),followRef=useRef(true);
 const [showLocalTools,setShowLocalTools]=useState(false);
 useEffect(()=>{if(!active||authorized)setShowLocalTools(false)},[active,authorized]);
 const [privacyOpen,setPrivacyOpen]=useState(false),[attachmentOpen,setAttachmentOpen]=useState(false),[expandedInput,setExpandedInput]=useState(false),[deep,setDeep]=useState(false),[followKey,setFollowKey]=useState(null);
 const context=dialogueContext(question,requestedAsset,researchRegistry);
 const locale=ru?"ru":"en",previous=context.symbol?previousDialogueTurn(turns,context.symbol,locale):null;
 const previousKey=previous?JSON.stringify([previous.id,previous.asset,previous.locale]):null;
 const follow=!!previousKey&&followKey===previousKey;
 const voiceEnabled=import.meta.env.VITE_MOBILE_DEVICE_VOICE_ENABLED==="true";
 const voice=useDeviceVoice({enabled:voiceEnabled,active,authorized,busy,locale,identity,question,historyOpen:history!==null,onDraft:value=>{setQuestion(value);setCompleted(false);setError("")}});
 const listening=["starting","listening"].includes(voice.status.state);
 const attachmentsEnabled=import.meta.env.VITE_MOBILE_ATTACHMENT_INTAKE_ENABLED==="true";
 const intake=useAttachmentIntake({enabled:attachmentsEnabled,active,authorized,busy,identity,history});
 const attachmentVisible=attachmentPanelVisible(attachmentsEnabled,attachmentOpen,intake.status);
 const attachmentPanelId=useId();
 const [nativeOpen,setNativeOpen]=useState(false);
 const nativeAvailable=independentNativeAvailable({enabled:import.meta.env.VITE_MOBILE_UHI_NATIVE_ENABLED==="true",authorized,active,busy,context:contextCard,seed,requestedAsset,historyOpen:history!==null,attachmentPending:intake.status!==null,listening});
 useEffect(()=>{if(!nativeAvailable)setNativeOpen(false)},[nativeAvailable]);
 const research=researchQuestion(question,deep,locale),continuation=continuationRequest({question:research,previous,follow,saved:consent,prepare:prepareQuestion}),prepared=continuation?.question??null;
 const archivePending=turns.some(turn=>turn.archived&&turn.pending);
 const submitAllowed=!!context.symbol&&!!prepared&&canSubmitResearch({admission,online,busy,question,consent,turnCount:turns.length,archiveUncertain:archiveUncertain||archivePending});
 useEffect(()=>{
  const root=workspaceRef.current,main=root?.closest(".app>main");
  if(!active||!root||!main)return;
  let frame=null;
  const sync=()=>{if(frame!==null)return;frame=requestAnimationFrame(()=>{
   frame=null;
   const parent=root.parentElement;if(!parent||root.getBoundingClientRect().width<=0)return;
   const slot=root.closest(".pane-slot");
   // The sheet uses flex allocation; avoid applying the main/split height to it.
   const height=slot?.hasAttribute("data-copilot-sheet")?null:(()=>{
    const host=root.closest(".panes.split>.pane-slot")??main,m=getComputedStyle(host),p=getComputedStyle(parent);
    return dialogueHeight({hostHeight:host.clientHeight,hostTop:host.getBoundingClientRect().top+host.clientTop,rootTop:root.getBoundingClientRect().top,scrollTop:host.scrollTop,hostBottomPadding:parseFloat(m.paddingBottom)||0,parentBottomPadding:parseFloat(p.paddingBottom)||0});
   })();
   if(height===null){if(root.style.getPropertyValue("--ai-usable-height"))root.style.removeProperty("--ai-usable-height");return}
   const value=height+"px";if(root.style.getPropertyValue("--ai-usable-height")!==value)root.style.setProperty("--ai-usable-height",value)
  });};
  const ro=new ResizeObserver(sync);ro.observe(main);ro.observe(root.parentElement);const pane=root.closest(".pane-slot");if(pane)ro.observe(pane);
  const panes=root.closest(".panes");if(panes)ro.observe(panes);
  const notice=main.querySelector(".navigation-notice");if(notice)ro.observe(notice);
  const visual=window.visualViewport;window.addEventListener("resize",sync);visual?.addEventListener("resize",sync);sync();
  return()=>{if(frame!==null)cancelAnimationFrame(frame);ro.disconnect();window.removeEventListener("resize",sync);visual?.removeEventListener("resize",sync);root.style.removeProperty("--ai-usable-height")};
 },[active]);
 useEffect(()=>{if(!active||history!==null||!followRef.current)return;const body=bodyRef.current;if(body)body.scrollTop=body.scrollHeight},[active,turns,!!pending,history]);
 function jumpLatest(){const body=bodyRef.current;if(!body)return;followRef.current=true;setAwayFromLatest(false);body.scrollTop=body.scrollHeight;}
 function fillQuestion(value){if(!authorized||busy)return;voice.stop();setQuestion(value.slice(0,1600));setCompleted(false);requestAnimationFrame(()=>inputRef.current?.focus({preventScroll:true}));}
 const blockedCopy={
  "preview-disabled":t("Live AI is disabled in this Preview.","Живой AI отключён в этой Preview."),
  "identity-disabled":t("Mobile sign-in is awaiting security acceptance.","Мобильный вход ожидает приёмки безопасности."),
  "sign-in-required":t("Sign in with VETO ID to request research.","Войдите через VETO ID для исследования."),
  restricted:t("The server has not granted AI access.","Сервер не разрешил доступ к AI."),
  "access-unavailable":t("AI access could not be verified. Check access in VETO ID.","Не удалось подтвердить доступ к AI. Проверьте доступ в VETO ID.")
 };

 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;askController.current?.abort()}},[]);
 const handoff=handoffDisposition({seed,appliedId:appliedSeed.current,epoch:identity.sessionEpoch,authorized,active,busy,historyOpen:history!==null,listening,attachmentPending:intake.status!==null,question});
 function applyHandoff(){if(!["APPLY","CONFIRM"].includes(handoff)||lock.current||!identity.isCurrentSession()||validateSeed?.(seed)===false)return;appliedSeed.current=seed.id;setFollowKey(null);onAsset(seed.symbol);setQuestion(seed.question);setCompleted(false);setError("");onSeedApplied?.(seed.id)}
 useEffect(()=>{if(handoff==="APPLY")applyHandoff()},[handoff,seed?.id]);
 const state=authorized?signatureState({operation,completed,error,online}):online?"restricted":"offline";
 const errors={
  "signed-out":t("Your session expired. Sign in again.","Сессия истекла. Войдите снова."),
  restricted:t("AI access is not authorized.","Доступ к AI не разрешён."),
  limited:t("Request limit reached. Try again later.","Лимит запросов исчерпан. Повторите позже."),
  busy:t("Another request is in progress.","Другой запрос уже выполняется."),
  superseded:t("Request is no longer current.","Запрос больше не актуален."),
  cancelled:t("Stopped waiting. The server may still finish the request.","Ожидание остановлено. Сервер может продолжить обработку."),
  unavailable:t("Server unavailable or request failed.","Сервер недоступен или запрос не выполнен."),
  "invalid-request":t("The server rejected this research request. Check its scope or content.","Сервер отклонил запрос. Проверьте контекст и содержание."),
  "dialogue-conflict":t("The saved dialogue changed or reached a limit. Reopen history or start a new dialogue.","Сохранённый диалог изменился или достиг лимита. Откройте историю либо начните новый диалог."),
  rejected:t("This request is outside the admitted mobile contract.","Запрос выходит за пределы разрешённого мобильного контракта."),
  "invalid-receipt":t("The response receipt could not be validated.","Не удалось проверить запись ответа.")
 };
 async function work(name,fn){if(!authorized||lock.current||!online)return;lock.current=true;setOperation(name);setError("");setCompleted(false);try{await fn();if(mounted.current&&name==="ask")setCompleted(true)}catch(e){if(mounted.current)setError(dialogueFailure(e?.message))}finally{lock.current=false;if(mounted.current){setOperation(null);setPending(null)}}}
 async function post(action,payload,signal){const result=await identity.aiRequest(action,payload,signal);if(!mounted.current||!identity.isCurrentSession())throw Error("superseded");if(signal?.aborted)throw Error("cancelled");if(result.state!=="received")throw Error(result.state);return result.data}
 async function ask(event){event.preventDefault();if(lock.current||!submitAllowed||listening||intake.isBlocked())return;voice.stop();followRef.current=true;setAwayFromLatest(false);
 const q=question.trim(),symbol=context.symbol,persistent=consent;
 const controller=new AbortController();askController.current=controller;
 try{await work("ask",async()=>{const id=persistent?(conversation??crypto.randomUUID()):null;
 setPending({question:q,asset:symbol});
 if(id){setConversation(id);setArchiveUncertain(true)}
 const data=await post(persistent?"dialogue_ask":"contextual_ask",persistent?{conversation_id:id,request_id:crypto.randomUUID(),symbol,locale,question:continuation.question,include_previous:continuation.includePrevious,consent_to_store:true}:{symbol,locale,question:prepared,external_planner:false},controller.signal);
 if(controller.signal.aborted)throw Error("cancelled");
 const reply=decodeReply(data,symbol);if(!reply)throw Error("invalid-receipt");setArchiveUncertain(false);
 const financialReference=projectReceivedCryptoResearch(data,symbol,Date.now());
 // A received answer updates the market view, not the user's explicit composer selection.
 onResultAsset(symbol);
 onSnapshot(symbol,reply,false,financialReference);
 const received=crypto.randomUUID();setReceivedId(received);setTurns(old=>[...old.slice(-19),{id:received,question:research,asset:symbol,locale,reply,financialReference}]);setQuestion("");setFollowKey(null);
 })}finally{if(askController.current===controller)askController.current=null}}
 async function requestPlan(scope){if(!planEnabled||!scope||lock.current||!authorized||!online)return;const controller=new AbortController();askController.current=controller;setPlanResult(null);try{await work("plan",async()=>{const data=await post("financial_plan",scope.payload,controller.signal);const result=decodeFinancialPlan(data,scope);if(!result)throw Error("invalid-receipt");setPlanResult(result)})}finally{if(askController.current===controller)askController.current=null}}
 function stopAsk(){if(operation==="ask")askController.current?.abort()}
 async function list(){voice.stop();await work("list",async()=>{setPlanResult(null);const data=decodeConversationList(await post("dialogue_list",{}));if(!data)throw Error("invalid-receipt");setHistory(data);setConfirm(null)})}
 async function open(id){await work("read",async()=>{const raw=await post("dialogue_read",{conversation_id:id}),restored=restoreArchiveState(raw,decodeConversation(raw,id));if(!restored)throw Error("invalid-receipt");const data=restored.turns;if(data.some(turn=>turn.reply))onValidatedHistory?.();setFollowKey(null);setDeep(false);setReceivedId(null);setAwayFromLatest(false);followRef.current=true;setTurns(data);setConversation(id);setConsent(true);setQuestion("");setHistory(null);setArchiveUncertain(restored.pending);onClearAsset?.();if(data.length){onResultAsset(data.at(-1).asset);for(const turn of data)if(turn.reply)onSnapshot(turn.asset,turn.reply,true)}})}
 async function remove(id){await work("delete",async()=>{const data=await post("dialogue_delete",{conversation_id:id});if(data?.deleted!==true||data?.conversation_id!==id)throw Error("invalid-receipt");if(conversation===id){setConversation(null);setTurns([]);setArchiveUncertain(false);setConsent(false)}setHistory(old=>old?.filter(x=>x.id!==id)??null);setConfirm(null)})}
 function reset(){if(!authorized||lock.current)return;voice.stop();intake.clear();setPlanResult(null);setDeep(false);setFollowKey(null);onClearAsset?.();onResetContext?.();setPrivacyOpen(false);setAttachmentOpen(false);setExpandedInput(false);followRef.current=true;setAwayFromLatest(false);setReceivedId(null);setTurns([]);setQuestion("");setConversation(null);setConsent(false);setHistory(null);setConfirm(null);setError("");setArchiveUncertain(false);setCompleted(false)}
 return <section ref={workspaceRef} className="live-dialogue" data-ai-admission={admission}><div className="workspace-bar dialogue-toolbar"><span className="eyebrow">{showLocalTools?t("Local drafts","Локальные черновики"):"VETO AI"}</span><div className="controls">{nativeAvailable&&<button type="button" className="native-home-entry" onClick={()=>setNativeOpen(true)}>{t("Native First","Native First")}</button>}{!authorized&&localTools&&<button type="button" className="icon-button" aria-label={showLocalTools?t("Back to AI","Назад к AI"):t("Local drafts","Локальные черновики")} aria-expanded={showLocalTools} onClick={()=>setShowLocalTools(v=>!v)}>{showLocalTools?<X size={20}/>:<Bookmark size={20}/>}</button>}<button type="button" className="icon-button" aria-label={t("New dialogue","Новый диалог")} disabled={!authorized||busy} onClick={reset}><Plus size={20}/></button><button type="button" className="icon-button" aria-label={t("History","История")} disabled={!authorized||busy||!online} onClick={list}><History size={20}/></button></div></div>
 <div ref={bodyRef} className="dialogue-body" onScroll={e=>{const el=e.currentTarget;const follow=followsLatest({height:el.scrollHeight,top:el.scrollTop,client:el.clientHeight});followRef.current=follow;setAwayFromLatest(!follow);}}>
 {!showLocalTools&&contextCard}
 {!authorized&&showLocalTools?localTools:!authorized?<div className="dialogue-welcome ai-admission-notice"><SignatureCore state={state} ru={ru} home/><h1>{t("Your financial intelligence","Ваш финансовый интеллект")}</h1><p role="status"><LockKeyhole size={14}/> {(admission==="restricted"||admission==="access-unavailable")?aiAccessMessage(identity.status?.aiReason,ru)??blockedCopy[admission]:blockedCopy[admission]??blockedCopy["access-unavailable"]}</p><button type="button" className="eye-watch" onClick={onIdentity}>VETO ID</button>{identity.status?.state==="verified"&&(admission==="restricted"||admission==="access-unavailable")&&<button type="button" className="eye-watch" disabled={!online||identity.busy} onClick={identity.refreshAccess}>{t("Check AI access again","Проверить доступ к AI")}</button>}</div>:history!==null?<div className="dialogue-history"><div className="history-head"><h2>{t("Conversations","Диалоги")}</h2><button disabled={busy} onClick={()=>setHistory(null)}>{t("Close","Закрыть")}</button></div>{history.length===0&&<p>{t("No saved conversations","Нет сохранённых диалогов")}</p>}{history.map(d=><div className="draft-row" key={d.id}><button className="draft-open" disabled={busy||!online} onClick={()=>open(d.id)}>{new Date(d.updatedAt).toLocaleString(ru?"ru":"en")} · {d.count}</button>{confirm===d.id?<button disabled={busy||!online} onClick={()=>remove(d.id)}>{t("Confirm delete","Подтвердить удаление")}</button>:<button disabled={busy} onClick={()=>setConfirm(d.id)}>{t("Delete","Удалить")}</button>}</div>)}</div>:<>
 {!turns.length&&!pending&&<div className="dialogue-welcome" data-veto-welcome="true"><SignatureCore state={state==="planning"?"idle":state} ru={ru} home/><h1>{t("What shall we explore?","Что исследуем сегодня?")}</h1><p>{t("Ask in your own words. Current research supports BTC, ETH and SOL.","Задавайте вопросы своими словами. Сейчас исследования поддерживают BTC, ETH и SOL.")}</p><div className="research-suggestions">{prioritizedQuestions(researchSuggestions(ru,requestedAsset),preferences,requestedAsset).map(q=><button type="button" key={q} disabled={busy} onClick={()=>fillQuestion(q)}><span>{q}</span><ArrowUpRight size={15} aria-hidden="true"/></button>)}</div>{active&&!contextCard&&<ReturnExperience summary={returnSummary} ru={ru} online={online} busy={busy} onHistory={list} onActivity={onReturnActivity}/>}</div>}
 {active&&authorized&&turns.length>0&&<DialogueTimeMachine key={identity.sessionEpoch+":"+String(conversation??"local")} turns={turns} ru={ru} renderAnswer={historical=><Answer turn={historical} ru={ru} voiceEnabled={false} voiceBusy={true} comparison={null}/>}/>}
 <div className="dialogue-stream">{turns.map((turn,i)=><article className="dialogue-turn" data-answer-enter={animateReceivedAnswer(turn,receivedId,active)?"true":undefined} key={turn.archived?"archive:"+turn.id:"local:"+(turn.id??i)}><div className="user-question"><small>{turn.asset}</small><p>{turn.question}</p></div>{turn.reply?<Answer turn={turn} comparison={compareDialogueObservations(turns,i)} ru={ru} voice={voice} voiceEnabled={voiceEnabled&&active} voiceBusy={busy||listening} onFollowup={!busy&&i===turns.length-1?(q,symbol)=>{onAsset(symbol);setFollowKey(turn.locale===locale?JSON.stringify([turn.id,turn.asset,turn.locale]):null);fillQuestion(q)}:undefined}/>:<p className="privacy-note">{turn.pending?t("Saved request pending · reopen history to check","Сохранённый запрос ожидает завершения · проверьте историю"):t("No completed validated answer","Нет завершённого проверенного ответа")}</p>}</article>)}{pending&&<article className="dialogue-turn"><div className="user-question"><small>{pending.asset}</small><p>{pending.question}</p></div><SignatureCore state={state} ru={ru} compact/></article>}{!pending&&!!turns.length&&(state==="error"||state==="offline"||state==="stopped"||state==="completed")&&<SignatureCore state={state} ru={ru} compact/>}</div></>}
 {authorized&&history===null&&planEnabled&&<FinancialPlanPanel ru={ru} registry={researchRegistry} busy={busy} online={online} result={planResult} onRequest={requestPlan} planning={operation==="plan"} onStop={()=>askController.current?.abort()} onEdit={()=>setPlanResult(null)}/>}
 {operation&&operation!=="ask"&&operation!=="plan"&&<p role="status">{t("Working with dialogue history…","Работа с историей диалогов…")}</p>}
 {!online&&<p className="privacy-note"><WifiOff size={14}/> {t("Connection unavailable","Нет подключения")}</p>}{(archiveUncertain||archivePending)&&<p role="status">{archivePending?t("A saved request is still pending. Reopen the conversation to check its status, or start a new one.","Сохранённый запрос ещё не завершён. Повторно откройте диалог для проверки либо начните новый."):t("Archive result uncertain. Reopen the saved conversation or start a new one before sending again.","Результат сохранения неизвестен. Откройте сохранённый диалог или начните новый перед повторной отправкой.")}</p>}{error&&<p role="alert">{errors[error]??errors.unavailable}</p>}
 </div>
 {authorized&&history===null&&awayFromLatest&&(turns.length>0||pending)&&<button type="button" className="dialogue-jump-latest" onClick={jumpLatest}><ArrowDown size={14}/>{t("Latest message","К последнему сообщению")}</button>}
 {authorized&&history===null&&
 <form className="composer live-composer" data-expanded={expandedInput} onSubmit={ask}>
 <div className="composer-options">{handoff==="CONFIRM"&&<div className="copilot-handoff-review" data-copilot-handoff="confirm"><strong>{t("Replace current draft?","Заменить текущий черновик?")}</strong><small>{seed.symbol} · {t("Unsent research reference","Неотправленная исследовательская ссылка")}</small><div className="research-mode-controls"><button type="button" onClick={applyHandoff}>{t("Use reference","Использовать ссылку")}</button><button type="button" onClick={()=>{appliedSeed.current=seed.id;onSeedApplied?.(seed.id)}}>{t("Keep my draft","Оставить мой черновик")}</button></div></div>}<details className="composer-context"><summary>{[context.symbol?context.symbol+" · Spot 1h":t("Research context","Контекст исследования"),deep?t("Deep","Глубокий"):null,follow?t("Follow-up","Продолжение"):null].filter(Boolean).join(" · ")}</summary><MobileIntelligencePreview ru={ru} authorized={authorized} active={active}/><div className="composer-market"><label>{t("Instrument","Инструмент")} <select disabled={busy} value={requestedAsset??""} onChange={e=>e.target.value?onAsset(e.target.value):onClearAsset?.()}><option value="">{t("From question","Из вопроса")}</option>{assets.map(a=><option key={a}>{a}</option>)}</select></label><small>{requestedAsset?t("Explicit context · applies until cleared","Явный контекст · действует до сброса"):t("Instrument inferred separately for each question","Инструмент определяется отдельно для каждого вопроса")} · Binance.US Spot · 1h</small></div><div className="research-mode-controls"><button type="button" aria-pressed={deep} disabled={busy} onClick={()=>setDeep(v=>!v)}>{t("Deep research","Глубокое исследование")}</button>{previous&&<button type="button" aria-pressed={follow} disabled={busy} onClick={()=>setFollowKey(follow?null:previousKey)}>{t("Continue previous question","Продолжить предыдущий вопрос")}</button>}</div>{follow&&<small>{t("Only the previous question is used as context. Earlier answers and receipts are not new evidence.","Используется только предыдущий вопрос. Прошлые ответы и записи не являются новыми доказательствами.")}</small>}</details>{question.trim().length>=3&&!prepared&&<small role="status" className="composer-context-notice">{t("Question and selected context exceed the request limit. Shorten the question or disable research context.","Вопрос с выбранным контекстом превышает лимит. Сократите вопрос или отключите контекст.")}</small>}{question.trim().length>=3&&!context.symbol&&<small role="status" className="composer-context-notice">{context.reason==="research-workspace"?t("Registered non-crypto instrument detected. Open its research workspace; this chat does not support it yet.","Найден инструмент другого класса. Откройте его исследование: этот чат пока его не поддерживает."):context.reason==="multiple"?t("This connection supports one instrument per request.","Это подключение поддерживает один инструмент за запрос."):context.reason==="conflict"?t("Question and selected instrument differ. Clear or change the context.","Инструмент вопроса отличается от выбранного. Измените или сбросьте контекст."):t("Choose BTC, ETH or SOL, or name it in your question. General dialogue is not connected yet.","Выберите BTC, ETH или SOL либо укажите в вопросе. Общий диалог пока не подключён.")}</small>}{context.reason==="research-workspace"&&!busy&&<div className="research-mode-controls">{context.research.map(symbol=><button key={symbol} type="button" onClick={()=>onOpenResearch("invest",symbol)}>{t("Research","Исследование")} · {symbol}</button>)}</div>}{context.reason==="missing"&&question.trim().length>=3&&!busy&&<div className="research-mode-controls"><button type="button" onClick={()=>onOpenResearch("global")}>{t("Global Markets","Мировые рынки")}</button><button type="button" onClick={()=>onOpenResearch("portfolio")}>VETO Portfolio</button><button type="button" onClick={()=>onOpenResearch("eye")}>VETO EYE</button></div>}{attachmentVisible&&<div id={attachmentPanelId}><AttachmentIntake intake={intake} ru={ru} busy={busy||listening}/></div>}{voiceNoticeVisible(voiceEnabled,voice.status.state)&&<small className="device-voice-note" role="status">{({starting:t("Starting local microphone…","Запуск локального микрофона…"),listening:t("Listening · text draft only","Слушаю · только черновик"),speaking:t("Reading aloud","Озвучивание"),"speech-starting":t("Starting local voice…","Запуск локального голоса…"),permission:t("Microphone permission denied","Нет разрешения на микрофон"),timeout:t("Local voice timed out. Try again or use text.","Время ожидания локальной речи истекло. Повторите или используйте текст."),unavailable:t("Local speech unavailable. Use keyboard/text.","Локальная речь недоступна. Используйте клавиатуру/текст."),"draft-limit":t("Dictation not added: draft limit or inactive session.","Диктовка не добавлена: лимит или неактивная сессия.")})[voice.status.state]??t("Device speech only · review before sending","Речь на устройстве · проверьте перед отправкой")}</small>}{privacyOpen&&<div className="composer-privacy"><label className="archive-option"><input type="checkbox" checked={consent} disabled={busy||turns.length>0||!!conversation} onChange={e=>setConsent(e.target.checked)}/>{t("Save dialogue","Сохранять диалог")}</label><small>{t("Without consent, messages are not sent to the conversation archive. Research only; no execution authority.","Без согласия сообщения не отправляются в архив диалогов. Только исследование; без полномочий исполнения.")}</small></div>}</div>
 <label className="question"><span className="sr-only">{t("Question","Вопрос")}</span><textarea ref={inputRef} rows={expandedInput?5:2} disabled={busy} value={question} maxLength={1600} placeholder={t("Ask VETO…","Спросите VETO…")} onChange={e=>{setQuestion(e.target.value);setCompleted(false);setError("")}}/></label>
 <div className="composer-foot"><div className="composer-controls">{voiceEnabled&&<button type="button" className="composer-icon" disabled={busy} aria-pressed={listening} aria-label={listening?t("Stop mic","Стоп микрофон"):t("Dictate","Диктовать")} title={listening?t("Stop mic","Стоп микрофон"):t("Dictate","Диктовать")} onClick={()=>listening?voice.stop():voice.listen()}><Mic size={18}/></button>}{attachmentsEnabled&&<button type="button" className="composer-icon" aria-label={t("Check attachment","Проверить вложение")} title={t("Check attachment","Проверить вложение")} aria-expanded={attachmentVisible} aria-controls={attachmentVisible?attachmentPanelId:undefined} disabled={!!intake.status} onClick={()=>setAttachmentOpen(v=>!v)}><Paperclip size={18}/></button>}<button type="button" className="composer-icon" aria-expanded={expandedInput} aria-label={expandedInput?t("Compact","Свернуть"):t("Expand","Развернуть")} title={expandedInput?t("Compact","Свернуть"):t("Expand","Развернуть")} onClick={()=>setExpandedInput(v=>!v)}>{expandedInput?<Minimize2 size={18}/>:<Maximize2 size={18}/>}</button><button type="button" className="composer-icon" aria-expanded={privacyOpen} data-archive-enabled={consent} aria-label={consent?t("Archive on","Архив вкл."):t("Archive off","Архив выкл.")} title={consent?t("Archive on","Архив вкл."):t("Archive off","Архив выкл.")} onClick={()=>setPrivacyOpen(v=>!v)}><BookOpen size={18}/>{consent&&<span className="composer-archive-dot" aria-hidden="true"/>}</button></div>{operation==="ask"?<button type="button" className="primary send-question" aria-label={t("Stop waiting","Остановить ожидание")} onClick={stopAsk}><Square size={18}/></button>:<button type="submit" className="primary send-question" aria-label={error&&!archiveUncertain?t("Retry request","Повторить запрос"):t("Ask VETO","Спросить VETO")} disabled={!submitAllowed||listening||intake.status!==null}><ArrowUp size={20}/></button>}</div></form>}{nativeOpen&&nativeAvailable&&<NativeHome key={identity.sessionEpoch+":"+locale} identity={identity} ru={ru} online={online} onClose={()=>setNativeOpen(false)} renderAnswer={turn=><Answer turn={turn} ru={ru} voiceEnabled={false} voiceBusy={true} comparison={null}/>}/>}</section>
}
