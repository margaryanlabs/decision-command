import React,{useEffect,useRef,useState} from "react";
import {ArrowUp,Mic,Square,Volume2} from "lucide-react";
import {SignatureCore} from "./signature-core.jsx";
import {useDeviceVoice} from "./use-device-voice.jsx";

export function MobileGeneralDialogue({identity,ru,online,onResearch}){
 const t=(en,r)=>ru?r:en,locale=ru?"ru":"en";
 const [question,setQuestion]=useState(""),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[turns,setTurns]=useState([]),[notice,setNotice]=useState("");
 const pending=useRef(null),alive=useRef(false),bottom=useRef(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;pending.current?.abort()}},[]);
 useEffect(()=>{bottom.current?.scrollIntoView({block:"nearest"})},[turns.length,busy]);
 const voiceEnabled=import.meta.env.VITE_MOBILE_DEVICE_VOICE_ENABLED==="true";
 const voice=useDeviceVoice({enabled:voiceEnabled,active:true,authorized:true,busy,locale,identity,question,onDraft:q=>{if(q.length<=1000){setQuestion(q);setConsent(false)}},scopeKey:"general"});
 const listening=["starting","listening"].includes(voice.status.state);
 async function submit(e){
  e.preventDefault();if(!consent||busy||pending.current||!online||!question.trim()||question.length>1000||!identity.isCurrentSession())return;
  voice.stop();const c=new AbortController(),q=question.trim();pending.current=c;setBusy(true);setConsent(false);setNotice("");
  try{
   const r=await identity.aiRequest("groq_dialogue",{question:q,locale,consent_to_external:true},c.signal);
   if(!alive.current||pending.current!==c||c.signal.aborted||!identity.isCurrentSession())return;
   const v=r?.data;
   if(r.state==="received"&&v?.version==="veto-groq-dialogue-v1"&&v.state==="DIALOGUE"&&typeof v.answer==="string"&&v.answer.trim()&&v.answer.length<=4000&&v.grants_execution_authority===false&&v.verified_evidence===false&&v.history_saved===false&&((v.provider==="groq"&&["openai/gpt-oss-20b","openai/gpt-oss-120b"].includes(v.model)&&v.external_calls===1)||(v.provider==="cloudflare"&&v.model==="@cf/zai-org/glm-4.7-flash"&&[1,2].includes(v.external_calls)))){
    setTurns(old=>[...old.slice(-19),{id:crypto.randomUUID(),question:q,answer:v.answer.replace(/\*/g,""),provider:v.provider}]);setQuestion("");
   }else setNotice(v?.state==="NATIVE_REQUIRED"?t("Open financial research for this question.","Откройте финансовый анализ для этого вопроса."):v?.state==="LIMITED"?t("Daily limit reached.","Дневной лимит исчерпан."):t("No valid dialogue response. Try again or open research.","Ответ диалога не получен. Повторите запрос или откройте анализ."));
  }catch{if(alive.current&&!c.signal.aborted)setNotice(t("Dialogue unavailable.","Диалог недоступен."))}
  finally{if(pending.current===c){pending.current=null;if(alive.current)setBusy(false)}}
 }
 return <section className="live-dialogue" data-general-dialogue="true"><div className="workspace-bar dialogue-toolbar"><span className="eyebrow">VETO AI</span><div className="controls"><button type="button" className="native-home-entry" disabled={busy} onClick={onResearch}>{t("Financial research","Финансовый анализ")}</button></div></div>
 <div className="dialogue-body">{!turns.length&&!busy&&<div className="dialogue-welcome"><SignatureCore state="idle" ru={ru} home/><h1>{t("What shall we explore?","Что обсудим?")}</h1><p>{t("General intelligence · ask in your own words.","Общий интеллект · задавай вопросы своими словами.")}</p></div>}
 <div className="dialogue-stream">{turns.map(turn=><article className="dialogue-turn" key={turn.id}><div className="user-question"><p>{turn.question}</p></div><div className="ai-answer"><strong>VETO AI</strong><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{turn.answer}</p><small>{turn.provider==="groq"?"Groq":"Cloudflare"} · {t("Model-generated dialogue","Ответ модели")}</small>{voiceEnabled&&<div className="answer-actions"><button type="button" disabled={busy||listening} onClick={()=>voice.status.id===turn.id?voice.stop():voice.speak(turn.id,turn.answer,locale)}><Volume2 size={15}/>{t("Read aloud","Озвучить")}</button></div>}</div></article>)}</div>{busy&&<SignatureCore state="waiting" ru={ru} compact/>}{notice&&<p role="status">{notice}</p>}<div ref={bottom}/></div>
 <form className="composer live-composer" onSubmit={submit}><label className="question"><textarea rows={2} aria-label={t("Question","Вопрос")} value={question} maxLength={1000} disabled={busy} placeholder={t("Ask VETO…","Спроси VETO…")} onChange={e=>{setQuestion(e.target.value);setConsent(false)}}/></label><label className="archive-option"><input type="checkbox" checked={consent} disabled={busy||listening} onChange={e=>setConsent(e.target.checked)}/>{t("Send this question to Groq or Cloudflare. No private account data or audio.","Отправить вопрос Groq или Cloudflare. Без данных аккаунта и аудио.")}</label><div className="composer-foot"><div className="composer-controls">{voiceEnabled&&<button type="button" className="composer-icon" aria-label={t("Dictate","Диктовать")} disabled={busy} onClick={()=>listening?voice.stop():voice.listen()}>{listening?<Square size={18}/>:<Mic size={18}/>}</button>}</div>{busy?<button type="button" className="primary send-question" aria-label={t("Stop waiting","Остановить ожидание")} onClick={()=>{pending.current?.abort();pending.current=null;setBusy(false);setNotice(t("Waiting stopped.","Ожидание остановлено."))}}><Square size={18}/></button>:<button type="submit" className="primary send-question" disabled={!online||!consent||listening||!question.trim()} aria-label={t("Ask VETO","Спросить VETO")}><ArrowUp size={20}/></button>}</div>{voice.status.state==="unavailable"&&<small role="status">{t("Local voice unavailable. Use text.","Локальный голос недоступен. Используйте текст.")}</small>}</form></section>
}
