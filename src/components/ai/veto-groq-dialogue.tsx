import {useEffect,useRef,useState,type FormEvent} from "react";
type Receipt={version:"veto-groq-dialogue-v1";state:"DIALOGUE";answer:string;provider:"groq"|"cloudflare";model:string;external_calls:1|2;personality:"veto-personality-v1";verified_evidence:false;grants_execution_authority:false;history_saved:false};
function decode(x:unknown):Receipt|null{
 if(!x||typeof x!=="object"||Array.isArray(x))return null;
 const v=x as Record<string,unknown>;
 if(Object.keys(v).length!==10||v["version"]!=="veto-groq-dialogue-v1"||v["state"]!=="DIALOGUE"||typeof v["answer"]!=="string"||!v["answer"].trim()||v["answer"].length>4000||!((v["provider"]==="groq"&&["openai/gpt-oss-20b","openai/gpt-oss-120b"].includes(String(v["model"]))&&v["external_calls"]===1)||(v["provider"]==="cloudflare"&&v["model"]==="@cf/zai-org/glm-4.7-flash"&&(v["external_calls"]===1||v["external_calls"]===2)))||v["personality"]!=="veto-personality-v1"||v["verified_evidence"]!==false||v["grants_execution_authority"]!==false||v["history_saved"]!==false)return null;
 return v as Receipt;
}
export function VetoGroqDialogue({ru,accessToken}:{ru:boolean;accessToken:string}){
 const t=(en:string,r:string)=>ru?r:en;
 const [question,setQuestion]=useState(""),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[answer,setAnswer]=useState<Receipt|null>(null),[status,setStatus]=useState("");
 const pending=useRef<AbortController|null>(null),epoch=useRef(0);
 useEffect(()=>{epoch.current++;pending.current?.abort();pending.current=null;setBusy(false);setAnswer(null);setQuestion("");setConsent(false);setStatus("");return()=>{epoch.current++;pending.current?.abort();pending.current=null}},[accessToken,ru]);
 async function submit(e:FormEvent){
  e.preventDefault();if(!consent||busy||pending.current||!question.trim()||Array.from(question).length>1000)return;
  const c=new AbortController(),scope=epoch.current;pending.current=c;setBusy(true);setAnswer(null);setStatus("");setConsent(false);
  try{
   const res=await fetch("/api/veto-synapse",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},body:JSON.stringify({action:"groq_dialogue",payload:{question:question.trim(),locale:ru?"ru":"en",consent_to_external:true}}),signal:c.signal});
   const raw:unknown=await res.json();
   if(epoch.current!==scope||pending.current!==c||c.signal.aborted)return;
   const result=res.ok?decode(raw):null;
   if(result){setAnswer(result);setQuestion("");return}
   const state=raw&&typeof raw==="object"?(raw as Record<string,unknown>)["state"]:null;
   setStatus(state==="NATIVE_REQUIRED"?t("Use Native financial research below.","Используйте финансовое исследование Native ниже."):state==="LIMITED"?t("Pilot request limit reached.","Лимит пилота исчерпан."):t("Dialogue unavailable or request rejected. Native research remains available.","Диалог недоступен или запрос отклонён. Native остаётся доступным."));
  }catch{if(epoch.current===scope&&!c.signal.aborted)setStatus(t("Dialogue unavailable. Native research remains available.","Диалог недоступен. Native остаётся доступным."))}
  finally{if(pending.current===c){pending.current=null;setBusy(false)}}
 }
 return <details className="vai-history-tools" data-veto-groq-pilot><summary>VETO AI · {t("General dialogue (pilot)","Общий диалог (пилот)")}</summary>
 <p>{t("External model via Groq or Cloudflare Workers AI if configured. No market data, account context or saved history. Do not enter private information.","Внешняя модель через Groq или Cloudflare Workers AI, если резерв настроен. Без котировок, контекста аккаунта и истории. Не вводите личные данные.")}</p>
 <form onSubmit={e=>void submit(e)}><textarea aria-label={t("General question","Общий вопрос")} value={question} maxLength={1000} disabled={busy} onChange={e=>setQuestion(e.target.value)}/>
 <label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>{t("Allow sending this question to Groq and, if needed, Cloudflare","Разрешаю отправить этот вопрос в Groq и при необходимости Cloudflare")}</label>
 <button type="submit" disabled={!consent||busy||!question.trim()}>{busy?t("Processing…","Обработка…"):t("Ask VETO","Спросить VETO")}</button>
 {busy&&<button type="button" onClick={()=>{pending.current?.abort();pending.current=null;setBusy(false);setStatus(t("Waiting stopped; provider completion unknown.","Ожидание остановлено; завершение у провайдера неизвестно."))}}>{t("Stop waiting","Остановить ожидание")}</button>}</form>
 {status&&<p role="status">{status}</p>}{answer&&<article><small>VETO Personality · {answer.provider==="groq"?"Groq":"Cloudflare Workers AI"} · {answer.model} · {t("Model-generated, not verified research","Ответ модели, не проверенное исследование")}</small><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{answer.answer}</p></article>}</details>;
}
