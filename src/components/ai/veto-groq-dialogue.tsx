import {useLayoutEffect,useRef,useState,type FormEvent} from "react";
import {Mic,Square,Volume2,ArrowUp,Copy} from "lucide-react";
import {appendDictation,createDeviceVoice,type DeviceVoice,type VoiceStatus} from "../../../mobile/src/device-voice.mjs";
type LocalTurn={id:number;question:string;receipt:Receipt};
type Receipt={version:"veto-groq-dialogue-v1";state:"DIALOGUE";answer:string;provider:"groq"|"cloudflare";model:string;external_calls:1|2;personality:"veto-personality-v1";verified_evidence:false;grants_execution_authority:false;history_saved:false};
function decode(x:unknown):Receipt|null{
 if(!x||typeof x!=="object"||Array.isArray(x))return null;
 const v=x as Record<string,unknown>;
 if(Object.keys(v).length!==10||v["version"]!=="veto-groq-dialogue-v1"||v["state"]!=="DIALOGUE"||typeof v["answer"]!=="string"||!v["answer"].trim()||v["answer"].length>4000||!((v["provider"]==="groq"&&["openai/gpt-oss-20b","openai/gpt-oss-120b"].includes(String(v["model"]))&&v["external_calls"]===1)||(v["provider"]==="cloudflare"&&v["model"]==="@cf/zai-org/glm-4.7-flash"&&(v["external_calls"]===1||v["external_calls"]===2)))||v["personality"]!=="veto-personality-v1"||v["verified_evidence"]!==false||v["grants_execution_authority"]!==false||v["history_saved"]!==false)return null;
 return v as Receipt;
}
export function VetoGroqDialogue({ru,accessToken,onResearch}:{ru:boolean;accessToken:string;onResearch:(question:string)=>void}){
 const t=(en:string,r:string)=>ru?r:en;
 const [question,setQuestion]=useState(""),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[turns,setTurns]=useState<LocalTurn[]>([]),[status,setStatus]=useState("");
 const lastTurn=turns[turns.length-1],answer=lastTurn?.receipt??null;
 const sequence=useRef(0),latest=useRef<HTMLDivElement|null>(null);
 const pending=useRef<AbortController|null>(null),epoch=useRef(0);
 const [voiceStatus,setVoiceStatus]=useState<VoiceStatus>({state:"idle",id:null});
 const engine=useRef<DeviceVoice|null>(null),panel=useRef<HTMLElement|null>(null),composer=useRef<HTMLTextAreaElement|null>(null);
 const draft=useRef(question);draft.current=question;
 const voiceAllowed=()=>!!panel.current?.isConnected&&!pending.current&&document.visibilityState!=="hidden";
 useLayoutEffect(()=>{
  const current=++epoch.current;
  pending.current?.abort();pending.current=null;setBusy(false);setTurns([]);sequence.current=0;setQuestion("");setConsent(false);setStatus("");setVoiceStatus({state:"idle",id:null});
  const controller=createDeviceVoice(window,setVoiceStatus,text=>{
   if(epoch.current!==current||!voiceAllowed())return false;
   const next=appendDictation(draft.current,text);
   if(next===null||next.length>1000)return false;
   draft.current=next;setQuestion(next);setConsent(false);return true;
  });
  engine.current=controller;
  const stop=()=>controller.stop();
  const hidden=()=>{if(document.visibilityState==="hidden")stop()};
  document.addEventListener("visibilitychange",hidden);window.addEventListener("blur",stop);window.addEventListener("pagehide",stop);
  return()=>{epoch.current++;pending.current?.abort();pending.current=null;controller.stop(false);engine.current=null;document.removeEventListener("visibilitychange",hidden);window.removeEventListener("blur",stop);window.removeEventListener("pagehide",stop)};
 },[accessToken,ru]);
 useLayoutEffect(()=>{latest.current?.scrollIntoView({block:"nearest"});},[turns.length,busy]);
 const listening=voiceStatus.state==="starting"||voiceStatus.state==="listening";
 const speaking=voiceStatus.state==="speech-starting"||voiceStatus.state==="speaking";
 const voiceNotice=voiceStatus.state==="permission"?t("Microphone permission denied.","Нет разрешения на микрофон."):voiceStatus.state==="unavailable"?t("Local speech unavailable on this device. Text input remains available.","Локальный голос недоступен на устройстве. Можно вводить текст."):voiceStatus.state==="timeout"?t("Voice request timed out.","Время ожидания голосового режима истекло."):voiceStatus.state==="draft-limit"?t("Draft limit reached.","Достигнут лимит текста."):listening?t("Listening on device…","Слушаю на устройстве…"):speaking?t("Reading on device…","Озвучиваю на устройстве…"):"";
 function listen(){const scope=epoch.current;if(voiceAllowed())engine.current?.listen(ru?"ru":"en",()=>epoch.current===scope&&voiceAllowed())}
 function speak(){const scope=epoch.current;if(answer&&voiceAllowed())engine.current?.speak("general-answer",answer.answer.replace(/\*\*/g,"").replace(/^#{1,3}\s+/gm,""),ru?"ru":"en",()=>epoch.current===scope&&voiceAllowed())}
 function edit(value:string){engine.current?.stop();draft.current=value;setQuestion(value);setConsent(false)}
 function formatAnswer(text:string){
  return text.split(/\n\s*\n/).filter(Boolean).map((block,index)=><div className="vai-personality-paragraph" key={index}>{block.split("\n").map((line,i)=>{
   const title=/^#{1,3}\s+(.+)$/.exec(line);
   const bullet=/^[-•]\s+(.+)$/.exec(line);
   const value=(title?.[1]??bullet?.[1]??line).replace(/\*/g,"");
   const parts=value.split(/(\*\*[^*\n]+\*\*)/g).map((part,j)=>part.startsWith("**")&&part.endsWith("**")?<strong key={j}>{part.slice(2,-2)}</strong>:part);
   return title?<h4 key={i}>{parts}</h4>:bullet?<p key={i} className="vai-personality-bullet"><span aria-hidden="true">•</span>{parts}</p>:<p key={i}>{parts}</p>
  })}</div>)
 }
 async function submit(e:FormEvent){
  e.preventDefault();if(!consent||busy||pending.current||!question.trim()||Array.from(question).length>1000)return;
  engine.current?.stop();const c=new AbortController(),scope=epoch.current;pending.current=c;const submitted=question.trim();setBusy(true);setStatus("");setConsent(false);
  try{
   const res=await fetch("/api/veto-synapse",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},body:JSON.stringify({action:"groq_dialogue",payload:{question:submitted,locale:ru?"ru":"en",consent_to_external:true}}),signal:c.signal});
   const raw:unknown=await res.json();
   if(epoch.current!==scope||pending.current!==c||c.signal.aborted)return;
   const result=res.ok?decode(raw):null;
   if(result){const id=++sequence.current;setTurns(old=>[...old.slice(-19),{id,question:submitted,receipt:result}]);setQuestion("");return}
   const state=raw&&typeof raw==="object"?(raw as Record<string,unknown>)["state"]:null;
   if(state==="NATIVE_REQUIRED"){onResearch(submitted);return;}
   setStatus(state==="NATIVE_REQUIRED"?t("Switch to Financial research for this question.","Переключитесь в режим «Финансовый анализ» для этого вопроса."):state==="LIMITED"?t("Daily request limit reached.","Дневной лимит запросов исчерпан."):t("Dialogue unavailable or request rejected. Native research remains available.","Диалог недоступен или запрос отклонён. Native остаётся доступным."));
  }catch{if(epoch.current===scope&&!c.signal.aborted)setStatus(t("Dialogue unavailable. Native research remains available.","Диалог недоступен. Native остаётся доступным."))}
  finally{if(pending.current===c){pending.current=null;setBusy(false)}}
 }
 return <section ref={panel} className="vai-personality atlas-conversation" data-veto-groq-pilot>
 <style>{`.atlas-conversation{display:flex;flex-direction:column;min-height:min(70vh,640px);border:0!important;background:transparent!important;box-shadow:none!important;width:100%;max-width:780px;margin:0 auto;padding:clamp(12px,3vw,28px)!important;box-sizing:border-box}.atlas-conversation .vai-personality-body{display:flex;flex-direction:column;flex:1;gap:18px;padding:0!important}.atlas-welcome{display:grid;justify-items:center;text-align:center;gap:12px;margin:auto 0;padding:40px 12px}.atlas-welcome h1{font-size:clamp(28px,5vw,44px);font-weight:500;letter-spacing:-.045em;margin:0}.atlas-welcome p{opacity:.7;margin:0;max-width:34ch}.atlas-conversation .vai-personality-answer{border:0!important;box-shadow:none!important;background:transparent!important;padding:12px 0!important}.atlas-conversation .vai-personality-text{font-size:15px;line-height:1.75;overflow-wrap:anywhere}.atlas-conversation .vai-personality-form{margin-top:auto;position:sticky;bottom:0;background:var(--vai-bg,inherit)}.atlas-conversation .vai-personality-compose{border-radius:20px;padding:10px}.atlas-conversation .vai-personality-consent{font-size:12px;opacity:.8}.atlas-conversation .atlas-details{font-size:12px;opacity:.7}.atlas-conversation .atlas-details summary{cursor:pointer}.atlas-conversation .vai-personality-send{background:#681A2B;color:#fff}.atlas-conversation .atlas-question{align-self:flex-end;border:1px solid currentColor;border-color:rgba(128,128,128,.25);border-radius:18px;padding:10px 15px;max-width:85%;white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 0 auto}.atlas-conversation .vai-personality-note{font-size:13px}`}</style>

 <div className="vai-personality-body">
 {!turns.length&&!busy&&<div className="atlas-welcome"><img src="/veto-mark.svg" alt="" width={64} height={64}/><h1>{t("What would you like to explore?","Что исследуем сегодня?")}</h1><p>{t("A clearer perspective begins with a question.","Большие решения начинаются с вопроса.")}</p></div>}
 {busy&&<div className="vai-personality-wait" role="status"><span className="vai-thinking-dots" aria-hidden="true"><i/><i/><i/></span>{t("Preparing your answer…","Готовлю ответ…")}</div>}
 {turns.slice(0,-1).map(turn=><div key={turn.id} className="vai-personality-paragraph"><p className="atlas-question">{turn.question}</p><article className="vai-personality-answer"><div className="vai-personality-answer-head"><img src="/veto-mark.svg" width={23} height={23} alt=""/><strong>ATLAS</strong></div><div className="vai-personality-text">{formatAnswer(turn.receipt.answer)}</div></article></div>)}
 {lastTurn&&<p className="atlas-question">{lastTurn.question}</p>}
 {answer&&<article className="vai-personality-answer"><div className="vai-personality-answer-head"><img src="/veto-mark.svg" width={23} height={23} alt=""/><strong>ATLAS</strong></div><div className="vai-personality-text">{formatAnswer(answer.answer)}</div><div className="vai-personality-actions">
 <button type="button" disabled={busy||listening} onClick={()=>speaking?engine.current?.stop():speak()}>{speaking?<Square size={15}/>:<Volume2 size={15}/>} {speaking?t("Stop audio","Остановить звук"):t("Read aloud","Озвучить")}</button>
 <button type="button" onClick={async()=>{const scope=epoch.current;try{await navigator.clipboard.writeText(answer.answer);if(scope===epoch.current)setStatus(t("Copied","Скопировано"))}catch{if(scope===epoch.current)setStatus(t("Copy unavailable","Копирование недоступно"))}}}><Copy size={15}/> {t("Copy","Копировать")}</button>
 </div><details className="atlas-details"><summary>{t("About this answer","Об ответе")}</summary><p>{answer.provider==="groq"?"Groq":"Cloudflare Workers AI"} · {t("Model-generated, not verified financial research.","Ответ модели, не проверенное финансовое исследование.")}</p></details></article>}
 <div ref={latest}/>
 {status&&<p role="status" className="vai-personality-note">{status}</p>}
 <form onSubmit={e=>void submit(e)} className="vai-personality-form">
 <div className="vai-personality-compose"><textarea ref={composer} aria-label={t("General question","Общий вопрос")} placeholder={t("Ask ATLAS…","Спроси ATLAS…")} value={question} maxLength={1000} disabled={busy} onChange={e=>edit(e.target.value)}/>
 <div className="vai-personality-controls"><button type="button" aria-label={listening?t("Stop microphone","Остановить микрофон"):t("Dictate","Диктовать")} aria-pressed={listening} disabled={busy} onClick={()=>listening?engine.current?.stop():listen()}>{listening?<Square size={19}/>:<Mic size={19}/>}</button><small>{question.length}/1000</small>
 {busy?<button type="button" aria-label={t("Stop waiting","Остановить ожидание")} onClick={()=>{pending.current?.abort();pending.current=null;setBusy(false);setStatus(t("Waiting stopped.","Ожидание остановлено."))}}><Square size={18}/></button>:<button type="submit" className="vai-personality-send" aria-label={t("Ask VETO","Спросить VETO")} disabled={!consent||busy||listening||!question.trim()}><ArrowUp size={21}/></button>}</div></div>
 <label className="vai-personality-consent"><input type="checkbox" checked={consent} disabled={busy||listening} onChange={e=>setConsent(e.target.checked)}/><span>{t("Send this question to Groq or Cloudflare if needed. No audio is uploaded.","Разрешаю отправить этот вопрос в Groq или при необходимости Cloudflare. Аудио не отправляется.")}</span></label>
 {voiceNotice&&<small role="status">{voiceNotice}</small>}
 </form></div></section>;
}
