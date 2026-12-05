// Local composer commands only. A transcript is never an execution request.
const COMMANDS = Object.freeze({
 en:Object.freeze({
  "veto enable deep research":Object.freeze({type:"research_mode",enabled:true}),
  "veto disable deep research":Object.freeze({type:"research_mode",enabled:false}),
  "veto expand composer":Object.freeze({type:"composer_size",enabled:true}),
  "veto collapse composer":Object.freeze({type:"composer_size",enabled:false})
 }),
 ru:Object.freeze({
  "вето включи глубокое исследование":Object.freeze({type:"research_mode",enabled:true}),
  "вето выключи глубокое исследование":Object.freeze({type:"research_mode",enabled:false}),
  "вето разверни поле ввода":Object.freeze({type:"composer_size",enabled:true}),
  "вето сверни поле ввода":Object.freeze({type:"composer_size",enabled:false})
 })
});
function normalized(text){
 if(typeof text!=="string"||text.length>160||/[\u0000-\u001f\u007f]/.test(text))return null;
 return text.trim().toLowerCase().replace(/^(veto|вето), */u,"$1 ").replace(/[.!]$/u,"").replace(/ +/g," ");
}
export function proposeVoiceCommand(text,locale,scopeKey){
 if(!Object.hasOwn(COMMANDS,locale)||typeof scopeKey!=="string"||!scopeKey||scopeKey.length>2048)return null;
 const phrase=normalized(text), commands=COMMANDS[locale];
 if(!phrase||!Object.hasOwn(commands,phrase))return null;
 return Object.freeze({...commands[phrase],locale,scopeKey,phrase});
}
export function confirmVoiceCommand(proposal,text,locale,scopeKey,approved){
 if(approved!==true||!proposal)return null;
 const fresh=proposeVoiceCommand(text,locale,scopeKey);
 if(!fresh||Object.keys(proposal).length!==5||!Object.keys(fresh).every(key=>Object.hasOwn(proposal,key)&&proposal[key]===fresh[key]))return null;
 return Object.freeze({type:fresh.type,enabled:fresh.enabled});
}
