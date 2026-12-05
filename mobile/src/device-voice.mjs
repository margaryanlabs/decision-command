// Device-local Web Speech only. Never upload audio, use a remote voice, or submit a question.
export function localVoice(voices,locale){
 if(!["ru","en"].includes(locale))return null;
 const lang=locale;
 return Array.from(voices??[]).filter(v=>v?.localService===true&&typeof v.lang==="string"&&v.lang.toLowerCase().split("-")[0]===lang).sort((a,b)=>Number(!!b.default)-Number(!!a.default))[0]??null;
}
export function appendDictation(draft,transcript){
 if(typeof draft!=="string"||typeof transcript!=="string")return null;
 const words=transcript.trim();if(!words)return null;
 const next=draft+(draft&&!/\s$/.test(draft)?" ":"")+words;
 return next.length<=1600?next:null;
}
export function createDeviceVoice(env,emit,accept){
 let current=null;
 const clearDeadline=job=>{if(job?.timer!=null){env.clearTimeout(job.timer);job.timer=null}};
 function deadline(job,ms){clearDeadline(job);if(typeof env.setTimeout==="function"&&typeof env.clearTimeout==="function")job.timer=env.setTimeout(()=>fail(job,"timeout"),ms)}
 const publish=(state,id=null)=>emit({state,id});
 function stop(notify=true){
  const old=current;current=null;clearDeadline(old);
  if(old?.recognition){try{old.recognition.abort()}catch{}}
  if(old?.utterance){try{env.speechSynthesis.cancel()}catch{}}
  if(notify)publish("idle");
 }
 function fail(job,state="unavailable"){if(current!==job)return;stop(false);publish(state)}
 function finish(job){if(current!==job)return;clearDeadline(job);current=null;publish("idle")}
 function valid(job){
  if(current!==job)return false;
  try{if(job.isCurrent()===true)return current===job}catch{}
  fail(job);return false;
 }
 function listen(locale,isCurrent=()=>true){
  stop(false);
  if(env.isSecureContext!==true||!["ru","en"].includes(locale)){publish("unavailable");return}
  const C=env.SpeechRecognition??env.webkitSpeechRecognition;
  if(typeof C!=="function"){publish("unavailable");return}
  let r;try{r=new C()}catch{publish("unavailable");return}
  if(!("processLocally" in r)){publish("unavailable");return}
  const job={recognition:r,isCurrent};current=job;
  try{
   r.processLocally=true;
   if(r.processLocally!==true){fail(job);return}
   r.lang=locale==="ru"?"ru-RU":"en-US";r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
   r.onstart=()=>{if(valid(job)){deadline(job,30000);publish("listening")}};
   r.onresult=e=>{
    if(!valid(job))return;
    if(r.processLocally!==true){fail(job);return}
    if(!e?.results||!Number.isSafeInteger(e.results.length)||e.results.length<0||e.results.length>128){fail(job);return}
    const from=e.resultIndex??0;
    if(!Number.isSafeInteger(from)||from<0||from>e.results.length){fail(job);return}
    const parts=[];let length=0;
    for(let i=from;i<e.results.length;i++){
     const result=e.results[i];
     if(!result||typeof result.isFinal!=="boolean"){fail(job);return}
     if(!result.isFinal)continue;
     const text=result[0]?.transcript;
     if(typeof text!=="string"){fail(job);return}
     if(text.length>1600||length+text.length+(parts.length?1:0)>1600){fail(job,"draft-limit");return}
     length+=text.length+(parts.length?1:0);parts.push(text);
    }
    const transcript=parts.join(" ").trim();if(!transcript)return;
    stop(false);let accepted=false;try{accepted=accept(transcript)===true}catch{}publish(accepted?"idle":"draft-limit");
   };
   r.onerror=e=>fail(job,["not-allowed","service-not-allowed"].includes(e.error)?"permission":"unavailable");
   r.onend=()=>finish(job);
   deadline(job,10000);publish("starting");if(valid(job))r.start();
  }catch{fail(job)}
 }
 function speak(id,text,locale,isCurrent=()=>true){
  stop(false);
  const synth=env.speechSynthesis,U=env.SpeechSynthesisUtterance;
  if(env.isSecureContext!==true||!["ru","en"].includes(locale)||!synth||typeof U!=="function"||typeof text!=="string"||!text.trim()||text.length>24000){publish("unavailable");return}
  let voice;try{voice=localVoice(synth.getVoices(),locale)}catch{publish("unavailable");return}
  if(!voice){publish("unavailable");return}
  let u;try{u=new U(text)}catch{publish("unavailable");return}
  const job={utterance:u,id,isCurrent};current=job;
  try{u.voice=voice;u.lang=voice.lang;if(u.voice?.localService!==true||u.voice.lang!==voice.lang){fail(job);return}u.onstart=()=>{if(valid(job)){clearDeadline(job);publish("speaking",id)}};u.onend=()=>finish(job);u.onerror=()=>fail(job);deadline(job,10000);publish("speech-starting",id);if(valid(job))synth.speak(u)}catch{fail(job)}
 }
 return {listen,speak,stop};
}
