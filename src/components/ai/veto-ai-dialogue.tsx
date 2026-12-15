import {ResearchDesk} from "@/components/research/desk";
import {useResearchSession} from "@/components/research/session";
import {Pulse} from "@/components/shared/veto-intelligence-pulse";
import {memo,useEffect,useId,useRef,useState,type FormEvent,type ReactNode} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {localizedPublicHref} from "@/lib/veto-charts-public-seo";
import {readVetoAppearance,setVetoAppearancePreference,VETO_APPEARANCE_STORAGE_KEY} from "@/components/system/veto-appearance-toggle";
import {continuityAiAsset,continuityHref} from "@/domain/veto-global-continuity";
import {ASSETS,decodeReply,marketRange,prepareQuestion,researchQuestion,researchExport,answerParagraphs,replyOverview,evidenceCitationIds,evidenceReceiptIds,previousDialogueTurn,followupSuggestions,decodeConversationList,decodeConversation,type Asset,type Reply,type SavedConversation} from "@/domain/veto-ai-dialogue";
import {projectReceivedCryptoResearch} from "@/domain/veto-crypto-research";
import {dialogueAuthReturnPath} from "@/domain/veto-pcc-ai-handoff";
import {VerifiedCandleChart} from "./verified-candle-chart";
import {ResearchVisuals} from "./research-visuals";
import {MemoryTimeline} from "./memory-timeline";
import {PccAiMemoryPanel} from "./pcc-ai-memory-panel";
import {VetoUhiCommercialPanel} from "./veto-uhi-commercial-panel";
import {VetoUhiFounderPanel} from "./veto-uhi-founder-panel";
import {VetoGroqDialogue} from "./veto-groq-dialogue";
import "./veto-ai-dialogue.css";

type Access="checking"|"authorized"|"signed-out"|"restricted"|"unavailable";
type Turn={id:number;asset:Asset;locale:"ru"|"en";question:string;reply:Reply|null;error:boolean;pending:boolean;archived:boolean;financialReference?:ReturnType<typeof projectReceivedCryptoResearch>;failure?:string};
const nativeFailureCodes=new Set(["GENERAL_ENGINE_REQUIRED","FINANCIAL_ENGINE_REQUIRED","SCOPE_CONFLICT","CONTEXT_REQUIRED","NATIVE_INTENT_UNSUPPORTED"]);
function dialogueFailure(error:unknown,ru:boolean):string{
 const code=error instanceof Error?error.message:"";
 const messages:Record<string,[string,string]>={
 GENERAL_ENGINE_REQUIRED:["This question needs the general dialogue engine. It is not enabled in this workspace yet.","Для этого вопроса нужен обычный диалог AI. Этот режим пока не подключён в данном пространстве."],
 FINANCIAL_ENGINE_REQUIRED:["This financial question needs a different research capability. The current market pilot cannot answer it reliably.","Для этого финансового вопроса нужен другой исследовательский режим. Текущий рыночный пилот не может ответить достоверно."],
 SCOPE_CONFLICT:["The question refers to a different instrument. Select the matching asset and try again.","Вопрос относится к другому инструменту. Выберите нужный актив и повторите."],
 CONTEXT_REQUIRED:["A follow-up needs an explicit previous question in the same research scope.","Для уточнения нужен предыдущий вопрос в том же исследовательском контексте."],
 NATIVE_INTENT_UNSUPPORTED:["This question is outside the supported research routes. No unrelated market analysis was substituted.","Этот вопрос пока не поддерживается исследовательскими маршрутами. Вместо него не подставлен посторонний обзор рынка."],
 AI_QUOTA:["Research request limit reached. No answer was generated.","Достигнут лимит исследовательских запросов. Ответ не сформирован."]
 };
 return messages[code]?.[ru?1:0]??(ru?"Подтверждённый ответ не получен. Повторите запрос.":"No verified response received. Please try again.");
}
const labels={market:["Market Brief","Обзор рынка"],challenge:["Challenge","Проверка гипотез"],macro:["Macro","Макроэкономика"],memory:["Financial Memory","Финансовая память"],sentinel:["Sentinel","Sentinel"],microstructure:["Microstructure","Микроструктура"]} as const;
function AiMark({pending=false}:{pending?:boolean}){
 return <span className="vai-mark" data-pending={pending} aria-hidden="true"><img src="/veto-mark.svg" alt="" width={25} height={25}/></span>;
}
function ReplyOverview({reply,ru,archived,financialReference}:{reply:Reply;ru:boolean;archived:boolean;financialReference:ReturnType<typeof projectReceivedCryptoResearch>}){
 const o=replyOverview(reply),s=o.snapshot;
 const receipt=!archived?financialReference?.context.observation:null;
 const tr=(en:string,rus:string)=>ru?rus:en;
 const money=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:8}).format(v);
 const pct=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumFractionDigits:2,minimumFractionDigits:2,signDisplay:"exceptZero"}).format(v)+"%";
 return <section className="vai-overview" aria-label={tr("Evidence overview","Обзор данных")}>
  <div className="vai-overview-head"><strong>{tr("Research overview","Результат исследования")}</strong><span className="vai-wait-label">WAIT</span></div>
  {!reply.research&&<p className="vai-coverage-line">{o.observed}/{o.total} {tr("sections observed","разделов с наблюдениями")}{o.historical>0?" · "+o.historical+" "+tr("historical","исторических"):""}{o.unavailable>0?" · "+o.unavailable+" "+tr("unavailable","недоступных"):""}</p>}
  {s&&<><div className="vai-snapshot"><div><small>{tr("Last observed close","Цена закрытия")}</small><strong>{money(s.close)} <small>USDT</small></strong></div><div><small>1h</small><strong>{pct(s.return1h)}</strong></div><div><small>24h</small><strong>{pct(s.return24h)}</strong></div></div><small className="vai-snapshot-time">{archived||s.stale?tr("Historical snapshot","Исторический снимок"):tr("Observation, not live quote","Наблюдение, не текущая котировка")} · {new Date(s.observedMs).toISOString()}</small></>}
  {receipt&&financialReference&&<details className="vai-financial-reference" data-veto-v3-financial-reference>
   <summary>{tr("Evidence provenance","Происхождение данных")} <span>Binance.US · Spot · 1h</span></summary>
   <dl><div><dt>{tr("Available at","Доступно с")}</dt><dd><time dateTime={new Date(receipt.availableMs).toISOString()}>{new Date(receipt.availableMs).toISOString()}</time></dd></div>
   <div><dt>{tr("Research cutoff","Граница исследования")}</dt><dd><time dateTime={new Date(financialReference.context.cutoffMs).toISOString()}>{new Date(financialReference.context.cutoffMs).toISOString()}</time></dd></div></dl>
   <small>{financialReference.clockBasis==="SERVER_RESEARCH_CUTOFF"?tr("Server research cutoff","Время исследования на сервере"):tr("Client receipt time","Время получения ответа")}. {tr("Server-reported evidence, not independent source verification or a live quote.","Доказательство сообщено сервером; не независимая проверка источника и не текущая котировка.")}</small>
  </details>}
  <small>{tr("Research only · no trading authority","Только исследование · без допуска к сделкам")}</small>
 </section>;
}
function EvidenceAnswer({reply,target,ru}:{reply:Reply;target:string;ru:boolean}){
 return <div className="vai-answer">{answerParagraphs(reply).map((paragraph,j)=><p key={j}>{paragraph.map((part,i)=>
  part.source!==null?<a key={i} className="vai-citation" href={"#"+target+"-"+part.source} title={part.id??undefined} aria-label={(ru?"Источник ":"Source ")+part.source} onClick={event=>{const details=document.getElementById(target),receipt=document.getElementById(target+"-"+part.source);if(!(details instanceof HTMLDetailsElement)||!receipt||!details.contains(receipt))return;details.open=true;if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();receipt.focus({preventScroll:true});receipt.scrollIntoView({block:"nearest",behavior:"auto"});}}>{part.source}</a>:part.text
 )}</p>)}</div>;
}
function DeepResearchCard({reply,ru,archived}:{reply:Reply;ru:boolean;archived:boolean}){
 const [exportError,setExportError]=useState(false);
 const report=reply.research;
 if(!report)return null;
 const tr=(en:string,rus:string)=>ru?rus:en;
 function download(){
  setExportError(false);
  try{
   const content=researchExport(reply);
   if(!content||!report)throw Error("EXPORT_UNAVAILABLE");
   const url=URL.createObjectURL(new Blob([content],{type:"application/json"}));
   try{
    const link=document.createElement("a");
    link.href=url;link.download="veto-research-"+report.symbol+"-"+report.as_of_ms+".json";
    document.body.append(link);try{link.click();}finally{link.remove();}
   }finally{window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }catch{setExportError(true);}
 }
 return <section className="vai-deep-report" aria-label={tr("Deep research report","Отчёт глубокого исследования")}>
  <div className="vai-deep-head"><div><small>VETO / DEEP RESEARCH</small><h2>{report.symbol} · 1h</h2></div>
   <button type="button" onClick={download}>{tr("Export JSON","Экспорт JSON")} ↓</button></div>
  <p className="vai-deep-time">{archived?tr("Saved snapshot · not refreshed","Сохранённый снимок · не обновлён"):tr("As of research cutoff","На момент исследования")} · {new Date(report.as_of_ms).toISOString()}</p>
  <div className="vai-deep-coverage"><div><strong>{report.observed}/4</strong><small>{tr("Available at cutoff","Доступно на момент анализа")}</small></div><div><strong>{report.historical}</strong><small>{tr("Historical","Исторических")}</small></div><div><strong>{report.unavailable}</strong><small>{tr("Unavailable","Недоступных")}</small></div></div>
  <div className="vai-deep-sections">{report.sections.map(s=><div key={s.tool}><span>{labels[s.tool][ru?1:0]}</span><small data-state={s.state}>{s.state==="OBSERVED"?tr("Observed","Наблюдение"):s.state==="HISTORICAL_STALE"?tr("Historical","Исторические данные"):tr("Unavailable","Нет данных")}</small></div>)}</div>
  <details><summary>{tr("Research fingerprint","Контрольный хеш исследования")}</summary><code>{report.evidence_fingerprint}</code><p>{tr("Server-generated fingerprint, not independent verification.","Хеш сформирован сервером, это не независимая проверка.")}</p></details>
  <small>{tr("Coverage is not independent-source count or model accuracy. WAIT · no trade authority.","Покрытие не равно числу независимых источников или точности модели. WAIT · без права на сделки.")}</small>
  {exportError&&<p role="status">{tr("Export unavailable.","Экспорт недоступен.")}</p>}
 </section>;
}
// Stable turn objects retain their rendered research while the composer changes.
const DialogueTurn=memo(function DialogueTurn({turn:t,ru}:{turn:Turn;ru:boolean}){
 const tr=(en:string,rus:string)=>ru?rus:en;
 const evidenceTarget="vai-evidence-"+useId();
 const formatter=new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:8});
 const format=(value:number)=>formatter.format(value);
 return <article className="vai-turn" key={t.id}><div className="vai-user"><small>{t.asset}</small><p>{t.question}</p></div><div className="vai-response" data-vai-response-state={t.pending?"pending":t.error?"error":t.reply?"received":"empty"} data-vai-archived={t.archived}><div className="vai-response-head"><AiMark pending={t.pending}/><strong>VETO AI</strong></div>{t.archived&&<small>{tr("Saved historical answer · not refreshed","Сохранённый ответ · данные не обновлены")}</small>}
      {t.pending?<div className="vai-thinking" role="status"><span className="vai-thinking-dots" aria-hidden="true"><i/><i/><i/></span><div><strong>{tr("Research request sent","Запрос исследования отправлен")}</strong><small>{tr("Waiting for the server response","Ожидаем ответ сервера")}</small></div></div>:t.error?<p role="status">{t.failure??dialogueFailure(null,ru)}</p>:t.reply&&<>
       <small>{t.reply.mode==="LLM_ROUTED"?tr("AI routing · computed evidence","AI-маршрутизация · расчётные данные"):tr("Rule-based financial research · not generative AI","Расчётное финансовое исследование · не генеративный AI")}</small>
       {!t.archived&&<span className="vai-sr-only" role="status">{tr("Research response received","Ответ исследования получен")}</span>}
       <ReplyOverview reply={t.reply} ru={ru} archived={t.archived} financialReference={t.financialReference??null}/>
       <DeepResearchCard reply={t.reply} ru={ru} archived={t.archived}/>
       {!t.reply.research&&/^(Deep research: |Глубокое исследование: )/.test(t.question)&&<p role="status">{tr("Deep Research receipt was not returned. Only the verified standard answer is shown.","Паспорт Deep Research не получен. Показан только проверенный стандартный ответ.")}</p>}
       <EvidenceAnswer reply={t.reply} target={evidenceTarget} ru={ru}/>
       <VerifiedCandleChart reply={t.reply} asset={t.asset} ru={ru} archived={t.archived}/>
       <ResearchVisuals reply={t.reply} asset={t.asset} ru={ru} archived={t.archived}/>
       <MemoryTimeline reply={t.reply} asset={t.asset} ru={ru} archived={t.archived}/>
       {(()=>{const range=marketRange(t.reply);return range&&<figure className="vai-range"><figcaption>{t.asset} · {tr("24h closed-price range","Диапазон закрытых цен за 24ч")} · {range.stale?tr("Historical","Исторический"):tr("Observation","Наблюдение")}</figcaption><div className="vai-range-track"><span style={{left:range.position+"%"}}/></div><div className="vai-range-values"><span>{format(range.low)}</span><strong>{tr("Close","Закрытие")}: {format(range.close)} USDT</strong><span>{format(range.high)}</span></div><small>{new Date(range.observedMs).toISOString()} · {tr("Not a live price chart","Не график текущих котировок")}</small></figure>;})()}
       <details className="vai-evidence" id={evidenceTarget}><summary>{tr("Evidence","Доказательства")} · {t.reply.evidence.length}</summary>{t.reply.evidence.map((e,i,all)=>{const ids=evidenceReceiptIds(e),globalIds=evidenceCitationIds(t.reply!);return <section key={e.tool}><strong>{labels[e.tool][ru?1:0]}</strong><p>{e.payload["state"]==="OBSERVED"?tr("Verified observation","Проверенное наблюдение"):e.payload["state"]==="HISTORICAL_STALE"?tr("Historical snapshot","Исторический снимок"):tr("Evidence unavailable","Доказательства недоступны")}</p>{ids.map(id=>{const n=globalIds.indexOf(id)+1,first=all.findIndex(other=>evidenceReceiptIds(other).includes(id))===i;return <code key={id} id={first?evidenceTarget+"-"+n:undefined} tabIndex={first?-1:undefined}>[{n}] {id}</code>;})}<details><summary>{tr("Source details","Детали источника")}</summary><pre>{JSON.stringify(e.payload,null,2)}</pre></details></section>;})}</details>
      </>}</div></article>;
});

/** An unknown chart instrument is not a request to analyze BTC. */
export function UnsupportedPilotHandoff({ru}:{ru:boolean}){
 const locale=ru?"ru":"en";
 return <section className="vai" lang={locale}><div className="vai-welcome">
  <h1>{ru?"Этот актив пока не поддерживается":"This asset is not supported yet"}</h1>
  <p role="status">{ru?"VETO AI сейчас поддерживает BTC, ETH и SOL. Выберите актив для нового исследования. Исходный вопрос не отправлен.":"VETO AI currently supports BTC, ETH and SOL. Choose an asset for a new research session. The original question was not submitted."}</p>
  <nav className="vai-public-nav" aria-label={ru?"Выбрать актив":"Choose an asset"}>
   {ASSETS.map(asset=><a key={asset} href={dialogueAuthReturnPath(asset,locale)}>{asset}</a>)}
  </nav>
  <a className="vai-login-link" href={localizedPublicHref("/veto-charts",locale)}>{ru?"Вернуться к графикам":"Back to Charts"}</a>
 </div></section>;
}

export function VetoAiDialogue({ru,initialAsset,restrictedWorkspace,embedded=false,handoffQuestion,assetLink=false}:{assetLink?:boolean;ru:boolean;initialAsset:Asset;restrictedWorkspace?:ReactNode|((asset:Asset)=>ReactNode);embedded?:boolean;handoffQuestion?:string}){
 const tr=(en:string,rus:string)=>ru?rus:en;
 const [connected,connect]=useState(assetLink);
 const [session]=useResearchSession();
 const [historySearch,setHistorySearch]=useState("");
 const stopped=useRef<AbortController|null>(null);
 useEffect(()=>{connect(assetLink);setHistorySearch("")},[session.owner,assetLink]);
 const [theme,setTheme]=useState<"dark"|"light">("dark");
 useEffect(()=>{
  setTheme(readVetoAppearance());
  const onAppearance=(event:Event)=>setTheme((event as CustomEvent<"dark"|"light">).detail==="light"?"light":"dark");
  const onStorage=(event:StorageEvent)=>{if(event.key===VETO_APPEARANCE_STORAGE_KEY||event.key===null)setTheme(readVetoAppearance());};
  window.addEventListener("veto:appearance-change",onAppearance);window.addEventListener("storage",onStorage);
  return()=>{window.removeEventListener("veto:appearance-change",onAppearance);window.removeEventListener("storage",onStorage);};
 },[]);
 const [asset,setAsset]=useState(initialAsset),[draft,setDraft]=useState(""),[turns,setTurns]=useState<Turn[]>([]);
 const [deep,setDeep]=useState(false);
 const [followTurn,setFollowTurn]=useState<number|null>(null),[access,setAccess]=useState<Access>("checking"),[busy,setBusy]=useState(false);
 const [showSynapse,setShowSynapse]=useState(false),[retry,setRetry]=useState(0);
 const [operatorAccess,setOperatorAccess]=useState(false);
 const request=useRef<AbortController|null>(null),token=useRef<string|null>(null),actor=useRef<string|null>(null),serial=useRef(0);
 const bottom=useRef<HTMLDivElement|null>(null),composerInput=useRef<HTMLTextAreaElement|null>(null);
 const [save,setSave]=useState(false),[conversation,setConversation]=useState<string|null>(null);
 const [history,setHistory]=useState<SavedConversation[]>([]),[historyOpen,setHistoryOpen]=useState(false);
 const [historyError,setHistoryError]=useState(false),[confirmDelete,setConfirmDelete]=useState(false);
 const [archiveUncertain,setArchiveUncertain]=useState(false);
 const locale=ru?"ru":"en";
 const operatorPreview=import.meta.env.VITE_DEPLOY_ENV==="ai-operator-preview";
 const [loginEmail,setLoginEmail]=useState(""),[loginCode,setLoginCode]=useState("");
 const [loginSent,setLoginSent]=useState(false),[loginBusy,setLoginBusy]=useState(false),[loginNotice,setLoginNotice]=useState("");
 const loginLock=useRef(false),loginRetryAt=useRef(0);
 async function previewLogin(event:FormEvent){
  event.preventDefault();
  if(!operatorPreview||access!=="signed-out"||loginLock.current)return;
  const client=vetoChartsSupabase(),email=loginEmail.trim().toLowerCase();
  if(!client||!email||email.length>254)return;
  if(!loginSent&&Date.now()<loginRetryAt.current){setLoginNotice(tr("Please wait before requesting another code.","Подождите перед повторным запросом кода."));return;}
  loginLock.current=true;setLoginBusy(true);setLoginNotice("");
  try{
   if(loginSent){
    if(!/^\d{6,8}$/.test(loginCode.trim()))throw Error("INVALID_CODE");
    const {error}=await client.auth.verifyOtp({email,token:loginCode.trim(),type:"email"});
    if(error)throw error;
    setLoginCode("");
   }else{
    const {error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:window.location.origin+dialogueAuthReturnPath(asset,locale)}});
    loginRetryAt.current=Date.now()+60000;
    if(error)throw error;
    setLoginSent(true);
    setLoginNotice(tr("Check your email for a code or sign-in link.","Проверьте почту: код или ссылка для входа."));
   }
  }catch{setLoginNotice(tr("Sign-in could not be confirmed. Check the email/code and try again later.","Вход не подтверждён. Проверьте почту и код, затем повторите."));}
  finally{loginLock.current=false;setLoginBusy(false);}
 }

 function clearHistory(){setArchiveUncertain(false);setSave(false);setConversation(null);setHistory([]);setHistoryOpen(false);setHistoryError(false);setConfirmDelete(false);}

 useEffect(()=>{
  const client=vetoChartsSupabase(); let alive=true; let check:AbortController|null=null; let revision=0;
  let checkingSession:{actor:string;token:string}|null=null;
  let initialDeadline:ReturnType<typeof setTimeout>|null=null;
  function stopInitialDeadline(){if(initialDeadline!==null){clearTimeout(initialDeadline);initialDeadline=null;}}
  function clear(){request.current?.abort();request.current=null;setBusy(false);setTurns([]);setDraft("");setFollowTurn(null);setDeep(false);setShowSynapse(false);setOperatorAccess(false);clearHistory();}
  function authorize(session:{access_token:string;user:{id:string}}|null){
   if(!alive)return;
   stopInitialDeadline();
   // Supabase may emit INITIAL_SESSION, SIGNED_IN and TOKEN_REFRESHED with the
   // same credentials while verification is pending. Do not restart the deadline.
   if(session&&check&&!check.signal.aborted&&checkingSession?.actor===session.user.id&&checkingSession.token===session.access_token)return;
   const next=session?.user.id??null;
   if(next!==actor.current){clear();actor.current=next;}
   check?.abort();check=null;checkingSession=null;token.current=null;request.current?.abort();request.current=null;setBusy(false);setOperatorAccess(false);setShowSynapse(false);
   setTurns(old=>old.map(t=>t.pending?{...t,pending:false,error:true}:t));
   if(!session){setAccess("signed-out");return;}
   const controller=new AbortController();check=controller;checkingSession={actor:session.user.id,token:session.access_token};setAccess("checking");
   // A hung gateway must not keep the dialogue in the checking state.
   const deadline=setTimeout(()=>{
    if(!alive||check!==controller||controller.signal.aborted)return;
    check=null;checkingSession=null;controller.abort();token.current=null;clear();setAccess("unavailable");
   },12000);
   void (async()=>{try{
    const response=await fetch("/api/veto-synapse?access=1",{cache:"no-store",signal:controller.signal,headers:{Authorization:"Bearer "+session.access_token}});
    if(!alive||controller.signal.aborted)return;
    if(!response.ok){clear();setAccess(response.status===401?"signed-out":response.status===403?"restricted":"unavailable");return;}
    const data:unknown=await response.json();
    if(!alive||controller.signal.aborted)return;
    if(!data||typeof data!=="object"||!("code" in data)||data.code!=="AUTHORIZED"){clear();setAccess("unavailable");return;}
    if (!("scope" in data)||(data.scope!=="operator"&&data.scope!=="dialogue")||(operatorPreview&&data.scope!=="operator")){clear();setAccess("restricted");return;}
    setOperatorAccess(data.scope==="operator");token.current=session.access_token;setAccess("authorized");
   }catch{if(alive&&!controller.signal.aborted){clear();setAccess("unavailable");}}
   finally{clearTimeout(deadline);if(check===controller){check=null;checkingSession=null;}}})();
  }
  if(!client){setAccess("unavailable");return;}
  setAccess("checking");
  const start=revision;
  initialDeadline=setTimeout(()=>{
   if(!alive||revision!==start)return;
   initialDeadline=null;revision++;token.current=null;clear();setAccess("unavailable");
  },12000);
  const sub=client.auth.onAuthStateChange((event,session)=>{
   revision++;
   // Supabase can re-emit SIGNED_IN when a tab regains focus.
   if((event==="SIGNED_IN"||event==="TOKEN_REFRESHED")&&session&&session.user.id===actor.current&&session.access_token===token.current)return;
   authorize(session);
  });
  void client.auth.getSession().then(({data,error})=>{if(alive&&revision===start){stopInitialDeadline();if(error){clear();setAccess("unavailable");}else authorize(data.session);}}).catch(()=>{if(alive&&revision===start){stopInitialDeadline();clear();setAccess("unavailable");}});
  return()=>{alive=false;stopInitialDeadline();check?.abort();request.current?.abort();request.current=null;token.current=null;sub.data.subscription.unsubscribe();};
 },[retry,operatorPreview]);
 useEffect(()=>{bottom.current?.scrollIntoView({block:"nearest"});},[turns.length]);
 const previous=previousDialogueTurn(turns,asset,locale);
 const follow=previous!==undefined&&followTurn===previous.id;
 const suggestions=previous?.reply?followupSuggestions(previous.reply,locale):[];
 function chooseFollowup(question:string){
  if(!previous||busy||request.current||access!=="authorized")return;
  setDraft(question);setFollowTurn(previous.id);setDeep(false);
  composerInput.current?.focus();
 }

 function reset(){setArchiveUncertain(false);request.current?.abort();request.current=null;setBusy(false);setTurns([]);setDraft("");setFollowTurn(null);setDeep(false);setConversation(null);setSave(false);setConfirmDelete(false);setHistoryError(false);}
 async function post(action:string,payload:object,controller:AbortController,accessToken:string){
  const response=await fetch("/api/veto-synapse",{method:"POST",cache:"no-store",signal:controller.signal,
   headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},body:JSON.stringify({action,payload})});
  if(request.current!==controller||controller.signal.aborted)throw Error("STALE");
  if(response.status===401||response.status===403){reset();clearHistory();token.current=null;setAccess(response.status===401?"signed-out":"restricted");setShowSynapse(false);throw Error("AUTH");}
  if(!response.ok){
   if(response.status===429)throw Error("AI_QUOTA");
   if(response.status===400){
    const failure:unknown=await response.json().catch(()=>null);
    if(request.current!==controller||controller.signal.aborted)throw Error("STALE");
    if(failure&&typeof failure==="object"&&"detail" in failure&&typeof failure.detail==="string"&&nativeFailureCodes.has(failure.detail))throw Error(failure.detail);
   }
   throw Error("UNAVAILABLE");
  }
  const raw:unknown=await response.json();
  if(request.current!==controller||controller.signal.aborted)throw Error("STALE");
  return raw;
 }
 async function manage(action:"list"|"read"|"delete",id?:string){
  if(busy||request.current||access!=="authorized"||!token.current)return;
  const controller=new AbortController(),accessToken=token.current;request.current=controller;setBusy(true);setHistoryError(false);
  const timeout=setTimeout(()=>controller.abort(),70000);
  try{
   if(action==="read"&&id){
    const data=decodeConversation(await post("dialogue_read",{conversation_id:id},controller,accessToken),id);
    if(!data||!data.length)throw Error("INVALID_HISTORY");
    setArchiveUncertain(false);setTurns(data);serial.current=data.length;setConversation(id);setSave(true);setDraft("");setFollowTurn(null);setDeep(false);setConfirmDelete(false);setHistoryOpen(false);
    const last=data.at(-1);if(last)setAsset(last.asset);
   }else if(action==="delete"&&id){
    if(conversation===id)setArchiveUncertain(true);
    const data=await post("dialogue_delete",{conversation_id:id},controller,accessToken);
    if(!data||typeof data!=="object"||!("deleted" in data)||data.deleted!==true||!("conversation_id" in data)||data.conversation_id!==id)throw Error("INVALID_DELETE");
    if(conversation===id){setArchiveUncertain(false);setTurns([]);setDraft("");setConversation(null);setSave(false);setFollowTurn(null);setConfirmDelete(false);}
    setHistory(old=>old.filter(c=>c.id!==id));
   }
   if(action==="list"){
    const data=decodeConversationList(await post("dialogue_list",{},controller,accessToken));
    if(!data)throw Error("INVALID_LIST");setHistory(data);
   }
  }catch{if(request.current===controller)setHistoryError(true);}
  finally{clearTimeout(timeout);if(request.current===controller){request.current=null;setBusy(false);}}
 }

 async function ask(event:FormEvent){
  event.preventDefault();
  if(busy||request.current||access!=="authorized"||!token.current)return;
  const question=researchQuestion(draft,deep,locale),combined=prepareQuestion(question,follow?previous?.question:undefined);
  if(draft.trim().length<3||!combined||(save&&(turns.length>=20||historyError||archiveUncertain)))return;
  const id=++serial.current,currentAsset=asset,controller=new AbortController(),accessToken=token.current;
  const persistent=save,conversationId=persistent?(conversation??crypto.randomUUID()):null,requestId=persistent?crypto.randomUUID():null;
  if(conversationId){setConversation(conversationId);setArchiveUncertain(true);}
  request.current=controller;setBusy(true);setDraft("");setFollowTurn(null);setDeep(false);
  setTurns(old=>[...old.slice(-19),{id,asset:currentAsset,locale,question,reply:null,error:false,pending:true,archived:false}]);
  const timeout=setTimeout(()=>controller.abort(),70000);
  try{
   const raw=await post(persistent?"dialogue_ask":"contextual_ask",persistent?
    {conversation_id:conversationId,request_id:requestId,symbol:currentAsset,locale,question,include_previous:follow,consent_to_store:true}:
    {symbol:currentAsset,locale,question:combined,external_planner:false},controller,accessToken);
   const reply=decodeReply(raw,currentAsset);
   if(!reply)throw Error("INVALID");
   const financialReference=projectReceivedCryptoResearch(raw,currentAsset,Date.now());
   if(request.current===controller&&!controller.signal.aborted){if(persistent)setArchiveUncertain(false);setTurns(old=>old.map(t=>t.id===id?{...t,reply,pending:false,financialReference}:t));}
  }catch(error){if(request.current===controller){if(persistent)setHistoryError(true);setTurns(old=>old.map(t=>t.id===id?{...t,error:true,pending:false,failure:stopped.current===controller?tr("Request stopped","Запрос остановлен"):dialogueFailure(error,ru)}:t));}}
  finally{clearTimeout(timeout);if(request.current===controller){request.current=null;setBusy(false);setTurns(old=>old.map(t=>t.id===id&&t.pending?{...t,pending:false,error:true}:t));}}
 }
 const prompts=[tr("What is happening in the market?","Что происходит на рынке?"),tr("Challenge the current hypothesis","Проверь текущую гипотезу и риски"),tr("What has financial memory recorded?","Что сохранила финансовая память?"),tr("What is the macro context?","Какой сейчас макроконтекст?")];
 useEffect(()=>{const field=composerInput.current;if(field){field.style.height="auto";field.style.height=Math.min(138,field.scrollHeight)+"px"}},[draft,connected]);
 if(!operatorPreview&&!embedded&&!connected)return <ResearchDesk ru={ru} connected={<button data-connected onClick={()=>connect(true)}>{access==="authorized"?tr("Account dialogue","Диалог аккаунта"):tr("Connected services","Сервисы")}</button>}/>;
 const Root=embedded?"section":"main";
 const publicAsset=continuityAiAsset(asset);
 return <Root className="vai" data-vai-embedded={embedded?"true":undefined} data-veto-ai-public={!operatorPreview? "true":undefined} data-theme={theme} lang={ru?"ru":"en"}>
  <header className="vai-header"><div><strong>VETO AI</strong><span>{tr("Financial intelligence","Финансовый интеллект")}</span></div>
   <div className="vai-controls">{!operatorPreview&&!embedded&&<button type="button" onClick={()=>connect(false)} disabled={busy}>{tr("Local research","Локальный анализ")}</button>}{operatorPreview&&<button type="button" onClick={()=>{const u=new URL(window.location.href);if(ru)u.searchParams.delete("lang");else u.searchParams.set("lang","ru");window.location.assign(u.toString());}}>{ru?"EN":"RU"}</button>}{access==="authorized"&&!showSynapse&&<button className="vai-mobile-new" type="button" disabled={busy} onClick={reset}>{tr("New chat","Новый чат")}</button>}<button type="button" onClick={()=>setVetoAppearancePreference(theme==="dark"?"light":"dark")}>{theme==="dark"?tr("Light","Светлая"):tr("Dark","Тёмная")}</button>
   {access==="authorized"&&operatorAccess&&restrictedWorkspace&&<button type="button" aria-pressed={showSynapse} onClick={()=>setShowSynapse(s=>!s)}>Synapse ↗</button>}</div>
  </header>
  {!operatorPreview&&!embedded&&publicAsset&&<nav className="vai-public-nav" data-global-continuity aria-label={tr("Public asset navigation","Переходы по публичному активу")}><a href={continuityHref("charts",publicAsset,ru)!} referrerPolicy="no-referrer">Charts · {publicAsset}</a><a href={continuityHref("atlas",publicAsset,ru)!} referrerPolicy="no-referrer">ATLAS · {publicAsset}</a><small>{tr("Asset only · current research, not the same contract or historical cutoff.","Только актив · текущий анализ, не тот же контракт или исторический срез.")}</small></nav>}
  {access==="authorized"&&operatorAccess&&showSynapse&&restrictedWorkspace?<section className="vai-private"><button type="button" onClick={()=>setShowSynapse(false)}>{tr("← Back to dialogue","← К диалогу")}</button>{actor.current&&token.current&&import.meta.env["VITE_VETO_UHI_FOUNDER_PREVIEW_ENABLED"]==="true"&&<VetoUhiFounderPanel key={actor.current} ru={ru} accessToken={token.current}/>}
   {typeof restrictedWorkspace==="function"?restrictedWorkspace(asset):restrictedWorkspace}</section>:
  <div className="vai-layout">
   <aside className="vai-side"><button type="button" onClick={reset} disabled={busy||access!=="authorized"}>＋ {tr("New conversation","Новый диалог")}</button>
    <p>{save?tr("Saved conversation","Сохранённый диалог"):tr("Current session","Текущая сессия")}</p><p>{tr("Session-only unless you opt in to storage.","Без сохранения — только текущая сессия.")}</p>
    {access==="authorized"&&turns.length>0&&<input type="search" value={historySearch} onChange={e=>setHistorySearch(e.target.value)} aria-label={tr("Search questions","Поиск по вопросам")} placeholder={tr("Search questions","Поиск по вопросам")}/>}
    {access==="authorized"&&turns.filter(t=>t.question.toLowerCase().includes(historySearch.toLowerCase())).slice(-8).map(t=><div key={t.id} className="vai-history"><small>{t.asset}</small><span>{t.question}</span></div>)}
   </aside>
   <section className="vai-chat" aria-label={tr("Financial dialogue","Финансовый диалог")}>
    <div className="vai-context"><label>{tr("Asset","Актив")} <select value={asset} disabled={busy||operatorPreview&&access!=="authorized"} onChange={e=>{if(ASSETS.includes(e.target.value as Asset)){setAsset(e.target.value as Asset);setFollowTurn(null);}}}>{ASSETS.map(a=><option key={a}>{a}</option>)}</select></label><span>1h · {tr("Research","Исследование")}</span><span>{tr("No trading authority","Без исполнения сделок")}</span></div>
    {access==="authorized"&&actor.current&&token.current&&import.meta.env["VITE_VETO_UHI_COMMERCIAL_PREVIEW_ENABLED"]==="true"&&
     <VetoUhiCommercialPanel key={actor.current} accessToken={token.current} ru={ru}/>}
    {access==="authorized"&&operatorAccess&&actor.current&&token.current&&import.meta.env["VITE_VETO_PCC_AI_CONTEXT_ENABLED"]==="true"&&
     <PccAiMemoryPanel key={actor.current+":"+asset} asset={asset} accessToken={token.current} ru={ru}/>}
    {access==="authorized"&&operatorAccess&&actor.current&&token.current&&import.meta.env["VITE_VETO_GROQ_PILOT_ENABLED"]==="true"&&<VetoGroqDialogue key={actor.current+":"+locale} ru={ru} accessToken={token.current}/>}
    {access==="authorized"&&<section className="vai-history-tools">
     <label><input type="checkbox" checked={save} disabled={busy||turns.length>0||conversation!==null} onChange={e=>setSave(e.target.checked)}/>{tr("Save this conversation on the server","Сохранять этот диалог на сервере")}</label>
     <button type="button" disabled={busy} aria-expanded={historyOpen} onClick={()=>{setHistoryOpen(v=>!v);if(!historyOpen)void manage("list");}}>{tr("Saved conversations","Сохранённые диалоги")}</button>
     {conversation&&<button type="button" disabled={busy} onClick={()=>setConfirmDelete(v=>!v)}>{tr("Delete saved chat","Удалить диалог")}</button>}
     {confirmDelete&&conversation&&<div role="group"><span>{tr("Permanently delete this saved conversation?","Удалить сохранённый диалог без восстановления?")}</span> <button type="button" disabled={busy} onClick={()=>void manage("delete",conversation)}>{tr("Delete","Удалить")}</button> <button type="button" onClick={()=>setConfirmDelete(false)}>{tr("Cancel","Отмена")}</button></div>}
     {archiveUncertain&&!busy&&<p role="status">{tr("Saved write not confirmed. Reopen this saved conversation or start a new one before sending again. Refreshing the list does not confirm a write.","Сохранение не подтверждено. Откройте этот сохранённый диалог или начните новый перед повторной отправкой. Обновление списка не подтверждает запись.")}</p>}
     {historyError&&<p role="status">{tr("Storage unavailable or request not confirmed. Refresh saved history before retrying. No automatic fallback.","Хранилище недоступно или запрос не подтверждён. Обновите историю перед повтором. Автоматического обхода нет.")}</p>}
     {historyOpen&&<div className="vai-saved-list"><button type="button" disabled={busy} onClick={()=>void manage("list")}>{tr("Refresh","Обновить")}</button>{history.map(c=><button type="button" key={c.id} disabled={busy} aria-pressed={conversation===c.id} onClick={()=>void manage("read",c.id)}>{new Date(c.updatedAt).toLocaleString(ru?"ru":"en")} · {c.count}</button>)}{!busy&&!historyError&&history.length===0&&<small>{tr("No saved conversations","Нет сохранённых диалогов")}</small>}</div>}
     {save&&<small>{tr("Questions and answers are stored in your account. Do not enter credentials or personal financial data. Limit: 20 turns per chat.","Вопросы и ответы сохраняются в аккаунте. Не вводите пароли и личные финансовые данные. До 20 запросов в диалоге.")}</small>}
    </section>}
    <div className="vai-messages" role="region" aria-label={tr("Conversation","Диалог")}>
     {access!=="authorized"?<div className="vai-welcome"><h1>{tr("Understand the market.","Понимай рынок.")}</h1><p>{tr("VETO AI · Your financial intelligence","VETO AI · Твой финансовый интеллект")}</p><p role="status">{access==="checking"?tr("Checking access…","Проверяем доступ…"):access==="signed-out"?tr("Sign in to your VETO account to start research.","Войди в аккаунт VETO, чтобы начать исследование."):access==="restricted"?tr("Closed research pilot. Public dialogue is not enabled yet.","Закрытый исследовательский пилот. Публичный диалог пока не открыт."):tr("The financial intelligence service is unavailable.","Финансовый интеллект недоступен.")}</p>
     {!operatorPreview&&access==="signed-out"&&<a className="vai-login-link" href={localizedPublicHref("/login",locale)}>{tr("Sign in with VETO ID","Войти с VETO ID")}</a>}
     {!operatorPreview&&<div className="vai-public-capabilities"><p>{tr("Explore the financial intelligence workspace","Исследуй пространство финансового интеллекта")}</p><div className="vai-prompts">{prompts.map(p=><button type="button" key={p} onClick={()=>setDraft(p)}>{p}</button>)}</div><small>{tr("Questions are not submitted until dialogue access is granted. No simulated answers.","Вопросы не отправляются до получения доступа к диалогу. Без имитации ответов.")}</small></div>}
     {operatorPreview&&access==="signed-out"&&<form className="vai-login" onSubmit={e=>void previewLogin(e)}>
      <label>{tr("Account email","Почта аккаунта")}<input type="email" required maxLength={254} autoComplete="email" value={loginEmail} disabled={loginBusy||loginSent} onChange={e=>setLoginEmail(e.target.value)}/></label>
      {loginSent&&<label>{tr("Email code","Код из письма")}<input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={loginCode} disabled={loginBusy} onChange={e=>setLoginCode(e.target.value)}/></label>}
      <button type="submit" disabled={loginBusy}>{loginSent?tr("Confirm sign-in","Подтвердить вход"):tr("Send sign-in code","Отправить код входа")}</button>
      {loginSent&&<button type="button" disabled={loginBusy} onClick={()=>{setLoginSent(false);setLoginCode("");setLoginNotice("");}}>{tr("Change email","Изменить почту")}</button>}
      {loginNotice&&<p role="status">{loginNotice}</p>}
     </form>}
     {operatorPreview&&access==="restricted"&&<button type="button" onClick={()=>void vetoChartsSupabase()?.auth.signOut()}>{tr("Sign out","Выйти")}</button>}
     {access!=="checking"&&<button type="button" onClick={()=>setRetry(n=>n+1)}>{tr("Check access again","Проверить доступ снова")}</button>}</div>:
     turns.length===0?<div className="vai-welcome"><Pulse state="idle"/><h1>{tr("What would you like to understand?","В чём вы хотите разобраться?")}</h1><p>{tr("Ask a financial question. VETO uses verified research evidence, not invented market data.","Задайте финансовый вопрос. VETO использует проверенные исследовательские данные, а не выдуманные котировки.")}</p><div className="vai-prompts">{prompts.map(p=><button type="button" key={p} onClick={()=>setDraft(p)}>{p}</button>)}</div></div>:
     turns.map(t=><DialogueTurn key={t.id} turn={t} ru={ru}/>)}
     <div ref={bottom}/>
    </div>
    {(access==="authorized"||!operatorPreview)&&<form className="vai-composer" onSubmit={e=>void ask(e)}>
     {access==="authorized"&&previous&&<div className="vai-context-composer">
      {!draft.trim()&&!busy&&suggestions.length>0&&<div className="vai-followup-suggestions" aria-label={tr("Suggested follow-ups","Уточняющие вопросы")}>{suggestions.map(question=><button key={question} type="button" onClick={()=>chooseFollowup(question)}>{question} <span aria-hidden="true">↗</span></button>)}</div>}
      <button type="button" className="vai-context-toggle" aria-pressed={follow} disabled={busy} onClick={()=>setFollowTurn(follow?null:previous.id)}>{follow?tr("Context included","Контекст включён"):tr("Include previous question","Добавить контекст")} · {asset.replace("USDT","")}</button>
      {follow&&<div className="vai-context-preview"><small>{tr("Previous question","Предыдущий вопрос")}</small><span>{previous.question}</span></div>}
      {follow&&draft.trim().length>=3&&!prepareQuestion(researchQuestion(draft,deep,locale),previous.question)&&<small role="status">{tr("Context exceeds the question limit. Shorten the draft or remove context.","Контекст превышает лимит запроса. Сократите текст или отключите контекст.")}</small>}
     </div>}
     {access==="authorized"&&<div className="vai-research-mode" role="group" aria-label={tr("Research mode","Режим исследования")}><button type="button" disabled={busy} aria-pressed={!deep} onClick={()=>setDeep(false)}>{tr("Dialogue","Диалог")}</button><button type="button" disabled={busy} aria-pressed={deep} onClick={()=>setDeep(true)}>{tr("Deep Research","Глубокий анализ")}</button>{deep&&<small>{tr("Four read-only sections · evidence at request cutoff","Четыре раздела · данные на момент запроса")}</small>}</div>}
     {access==="authorized"&&!busy&&!draft.trim()&&turns.length===0&&handoffQuestion&&prepareQuestion(handoffQuestion)&&<button type="button" className="vai-context-toggle" onClick={()=>{setDraft(handoffQuestion.trim());composerInput.current?.focus();}}>{tr("Use the suggested question","Использовать предложенный вопрос")}</button>}
     {busy&&request.current&&<button type="button" onClick={()=>{stopped.current=request.current;request.current?.abort()}}>{tr("Stop","Остановить")}</button>}
     {!busy&&!save&&turns.at(-1)?.error&&<button type="button" onClick={()=>{setDraft(turns.at(-1)!.question);setTurns(old=>old.slice(0,-1));composerInput.current?.focus()}}>{tr("Edit and retry","Изменить и повторить")}</button>}
     <div className="vai-input"><textarea ref={composerInput} aria-label={tr("Financial question","Финансовый вопрос")} value={draft} maxLength={1600} disabled={busy} onChange={e=>setDraft(e.target.value)} placeholder={tr("Ask VETO AI…","Спроси VETO AI…")}/><button type="submit" disabled={access!=="authorized"||busy||(save&&(turns.length>=20||historyError||archiveUncertain))||draft.trim().length<3||!prepareQuestion(researchQuestion(draft,deep,locale),follow?previous?.question:undefined)} aria-label={tr("Send question","Отправить вопрос")}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button></div>
     <small className="vai-composer-count">{draft.length}/1600</small>
     <small>{access==="authorized"?tr("Verified research · no trading signals","Проверяемые исследования · без торговых сигналов"):tr("Public workspace preview · dialogue access required","Открытый интерфейс · для отправки вопроса нужен доступ к диалогу")}</small>
    </form>}
   </section>
  </div>}
 </Root>;
}
