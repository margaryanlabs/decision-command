import {useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {ASSETS,decodeReply,marketRange,prepareQuestion,type Asset,type Reply} from "@/domain/veto-ai-dialogue";
import "./veto-ai-dialogue.css";

type Access="checking"|"authorized"|"signed-out"|"restricted"|"unavailable";
type Turn={id:number;asset:Asset;question:string;reply:Reply|null;error:boolean;pending:boolean};
const labels={market:["Market Brief","Обзор рынка"],challenge:["Challenge","Проверка гипотез"],macro:["Macro","Макроэкономика"],memory:["Financial Memory","Финансовая память"],sentinel:["Sentinel","Sentinel"],microstructure:["Microstructure","Микроструктура"]} as const;
export function VetoAiDialogue({ru,initialAsset,restrictedWorkspace}:{ru:boolean;initialAsset:Asset;restrictedWorkspace?:ReactNode}){
 const tr=(en:string,rus:string)=>ru?rus:en;
 const [theme,setTheme]=useState<"dark"|"light">("dark");
 const [asset,setAsset]=useState(initialAsset),[draft,setDraft]=useState(""),[turns,setTurns]=useState<Turn[]>([]);
 const [follow,setFollow]=useState(false),[access,setAccess]=useState<Access>("checking"),[busy,setBusy]=useState(false);
 const [showSynapse,setShowSynapse]=useState(false),[retry,setRetry]=useState(0);
 const request=useRef<AbortController|null>(null),token=useRef<string|null>(null),actor=useRef<string|null>(null),serial=useRef(0);
 const bottom=useRef<HTMLDivElement|null>(null);
 useEffect(()=>{
  const client=vetoChartsSupabase(); let alive=true; let check:AbortController|null=null; let revision=0;
  function clear(){request.current?.abort();request.current=null;setBusy(false);setTurns([]);setDraft("");setFollow(false);setShowSynapse(false);}
  function authorize(session:{access_token:string;user:{id:string}}|null){
   if(!alive)return;
   const next=session?.user.id??null;
   if(next!==actor.current){clear();actor.current=next;}
   check?.abort();token.current=null;request.current?.abort();request.current=null;setBusy(false);
   setTurns(old=>old.map(t=>t.pending?{...t,pending:false,error:true}:t));
   if(!session){setAccess("signed-out");return;}
   const controller=new AbortController();check=controller;setAccess("checking");
   void (async()=>{try{
    const response=await fetch("/api/veto-synapse?access=1",{cache:"no-store",signal:controller.signal,headers:{Authorization:"Bearer "+session.access_token}});
    if(!alive||controller.signal.aborted)return;
    if(!response.ok){clear();setAccess(response.status===401?"signed-out":response.status===403?"restricted":"unavailable");return;}
    const data:unknown=await response.json();
    if(!alive||controller.signal.aborted)return;
    if(!data||typeof data!=="object"||!("code" in data)||data.code!=="AUTHORIZED"){clear();setAccess("unavailable");return;}
    token.current=session.access_token;setAccess("authorized");
   }catch{if(alive&&!controller.signal.aborted){clear();setAccess("unavailable");}}})();
  }
  if(!client){setAccess("unavailable");return;}
  const sub=client.auth.onAuthStateChange((_event,session)=>{revision++;authorize(session);});
  const start=revision;
  void client.auth.getSession().then(({data,error})=>{if(alive&&revision===start){if(error){clear();setAccess("unavailable");}else authorize(data.session);}}).catch(()=>{if(alive&&revision===start){clear();setAccess("unavailable");}});
  return()=>{alive=false;check?.abort();request.current?.abort();request.current=null;token.current=null;sub.data.subscription.unsubscribe();};
 },[retry]);
 useEffect(()=>{bottom.current?.scrollIntoView({block:"nearest"});},[turns.length,busy]);
 const previous=[...turns].reverse().find(t=>t.asset===asset&&t.reply!==null);
 function reset(){request.current?.abort();request.current=null;setBusy(false);setTurns([]);setDraft("");setFollow(false);}
 async function ask(event:FormEvent){
  event.preventDefault();
  if(busy||request.current||access!=="authorized"||!token.current)return;
  const question=draft.trim(),combined=prepareQuestion(question,follow?previous?.question:undefined);
  if(!combined)return;
  const id=++serial.current,currentAsset=asset,controller=new AbortController(),accessToken=token.current;
  request.current=controller;setBusy(true);setDraft("");setFollow(false);
  setTurns(old=>[...old.slice(-19),{id,asset:currentAsset,question,reply:null,error:false,pending:true}]);
  const timeout=setTimeout(()=>controller.abort(),70000);
  try{
   const response=await fetch("/api/veto-synapse",{method:"POST",cache:"no-store",signal:controller.signal,
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},
    body:JSON.stringify({action:"contextual_ask",payload:{symbol:currentAsset,locale:ru?"ru":"en",question:combined,external_planner:false}})});
   if(request.current!==controller)return;
   if(response.status===401||response.status===403){reset();token.current=null;setAccess(response.status===401?"signed-out":"restricted");setShowSynapse(false);return;}
   if(!response.ok)throw Error("UNAVAILABLE");
   const reply=decodeReply(await response.json(),currentAsset);
   if(!reply)throw Error("INVALID");
   if(request.current===controller&&!controller.signal.aborted)setTurns(old=>old.map(t=>t.id===id?{...t,reply,pending:false}:t));
  }catch{if(request.current===controller)setTurns(old=>old.map(t=>t.id===id?{...t,error:true,pending:false}:t));}
  finally{clearTimeout(timeout);if(request.current===controller){request.current=null;setBusy(false);setTurns(old=>old.map(t=>t.id===id&&t.pending?{...t,pending:false,error:true}:t));}}
 }
 const prompts=[tr("What is happening in the market?","Что происходит на рынке?"),tr("Challenge the current hypothesis","Проверь текущую гипотезу и риски"),tr("What has financial memory recorded?","Что сохранила финансовая память?"),tr("What is the macro context?","Какой сейчас макроконтекст?")];
 const format=(value:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:8}).format(value);
 return <main className="vai" data-theme={theme} lang={ru?"ru":"en"}>
  <header className="vai-header"><div><strong>VETO AI</strong><span>{tr("Financial intelligence","Финансовый интеллект")}</span></div>
   <div className="vai-controls">{access==="authorized"&&!showSynapse&&<button className="vai-mobile-new" type="button" onClick={reset}>{tr("New chat","Новый чат")}</button>}<button type="button" onClick={()=>setTheme(t=>t==="dark"?"light":"dark")}>{theme==="dark"?tr("Light","Светлая"):tr("Dark","Тёмная")}</button>
   {access==="authorized"&&restrictedWorkspace&&<button type="button" aria-pressed={showSynapse} onClick={()=>setShowSynapse(s=>!s)}>Synapse ↗</button>}</div>
  </header>
  {access==="authorized"&&showSynapse&&restrictedWorkspace?<section className="vai-private"><button type="button" onClick={()=>setShowSynapse(false)}>{tr("← Back to dialogue","← К диалогу")}</button>{restrictedWorkspace}</section>:
  <div className="vai-layout">
   <aside className="vai-side"><button type="button" onClick={reset} disabled={access!=="authorized"}>＋ {tr("New conversation","Новый диалог")}</button>
    <p>{tr("Current session","Текущая сессия")}</p><p>{tr("History is kept only until sign-out or reload.","История хранится до выхода или перезагрузки.")}</p>
    {turns.slice(-8).map(t=><div key={t.id} className="vai-history"><small>{t.asset}</small><span>{t.question}</span></div>)}
   </aside>
   <section className="vai-chat" aria-label={tr("Financial dialogue","Финансовый диалог")}>
    <div className="vai-context"><label>{tr("Asset","Актив")} <select value={asset} disabled={busy||access!=="authorized"} onChange={e=>{if(ASSETS.includes(e.target.value as Asset)){setAsset(e.target.value as Asset);setFollow(false);}}}>{ASSETS.map(a=><option key={a}>{a}</option>)}</select></label><span>1h · Research</span><span>{tr("No trading authority","Без исполнения сделок")}</span></div>
    <div className="vai-messages" aria-live="polite">
     {access!=="authorized"?<div className="vai-welcome"><h1>VETO AI</h1><p>{access==="checking"?tr("Checking access…","Проверяем доступ…"):access==="signed-out"?tr("Sign in to your authorized research account.","Войдите в авторизованный исследовательский аккаунт."):access==="restricted"?tr("This pilot requires operator access. Public dialogue is not enabled.","Пилот требует операторского доступа. Публичный диалог не включён."):tr("The financial intelligence service is unavailable.","Финансовый интеллект недоступен.")}</p>
     {access!=="checking"&&<button type="button" onClick={()=>setRetry(n=>n+1)}>{tr("Check access again","Проверить доступ снова")}</button>}</div>:
     turns.length===0?<div className="vai-welcome"><h1>{tr("Understand the market.","Понимай рынок.")}</h1><p>{tr("Ask a financial question. VETO uses verified research evidence, not invented market data.","Задайте финансовый вопрос. VETO использует проверенные исследовательские данные, а не выдуманные котировки.")}</p><div className="vai-prompts">{prompts.map(p=><button type="button" key={p} onClick={()=>setDraft(p)}>{p}</button>)}</div></div>:
     turns.map(t=><article className="vai-turn" key={t.id}><div className="vai-user"><small>{t.asset}</small><p>{t.question}</p></div><div className="vai-response"><strong>VETO AI</strong>
      {t.pending?<p role="status">{tr("Checking evidence…","Проверяем доказательства…")}</p>:t.error?<p role="status">{tr("No verified response received. Please try again.","Подтверждённый ответ не получен. Повторите запрос.")}</p>:t.reply&&<>
       <small>{t.reply.mode==="LLM_ROUTED"?tr("AI routing · computed evidence","AI-маршрутизация · расчётные данные"):tr("Rule-based financial research · not generative AI","Расчётное финансовое исследование · не генеративный AI")}</small>
       <p className="vai-answer">{t.reply.answer}</p>
       {(()=>{const range=marketRange(t.reply);return range&&<figure className="vai-range"><figcaption>{t.asset} · {tr("24h closed-price range","Диапазон закрытых цен за 24ч")} · {range.stale?tr("Historical","Исторический"):tr("Observation","Наблюдение")}</figcaption><div className="vai-range-track"><span style={{left:range.position+"%"}}/></div><div className="vai-range-values"><span>{format(range.low)}</span><strong>{tr("Close","Закрытие")}: {format(range.close)} USDT</strong><span>{format(range.high)}</span></div><small>{new Date(range.observedMs).toISOString()} · {tr("Not a live price chart","Не график текущих котировок")}</small></figure>;})()}
       <details className="vai-evidence"><summary>{tr("Evidence","Доказательства")} · {t.reply.evidence.length}</summary>{t.reply.evidence.map(e=><section key={e.tool}><strong>{labels[e.tool][ru?1:0]}</strong><p>{e.payload["state"]==="OBSERVED"?tr("Verified observation","Проверенное наблюдение"):e.payload["state"]==="HISTORICAL_STALE"?tr("Historical snapshot","Исторический снимок"):tr("Evidence unavailable","Доказательства недоступны")}</p>{typeof e.payload["evidence_id"]==="string"&&<code>{e.payload["evidence_id"]}</code>}<details><summary>{tr("Source details","Детали источника")}</summary><pre>{JSON.stringify(e.payload,null,2)}</pre></details></section>)}</details>
      </>}</div></article>)}
     <div ref={bottom}/>
    </div>
    {access==="authorized"&&<form className="vai-composer" onSubmit={e=>void ask(e)}>
     {previous&&<label className="vai-follow"><input type="checkbox" checked={follow} disabled={busy} onChange={e=>setFollow(e.target.checked)}/>{tr("Include previous question for this asset","Добавить предыдущий вопрос по этому активу")}</label>}
     <div className="vai-input"><textarea aria-label={tr("Financial question","Финансовый вопрос")} value={draft} maxLength={1600} disabled={busy} onChange={e=>setDraft(e.target.value)} placeholder={tr("Ask VETO AI…","Спроси VETO AI…")}/><button type="submit" disabled={busy||!prepareQuestion(draft,follow?previous?.question:undefined)}>{tr("Send","Отправить")} ↑</button></div>
     <small>{tr("Research pilot · external model calls disabled · no trade signals","Исследовательский пилот · внешние модели отключены · без торговых сигналов")}</small>
    </form>}
   </section>
  </div>}
 </main>;
}
