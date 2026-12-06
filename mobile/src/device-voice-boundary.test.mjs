import test from "node:test";
import assert from "node:assert/strict";
import {createDeviceVoice,localVoice} from "./device-voice.mjs";
function fixture(){
 const states=[],instances=[],spoken=[],drafts=[];
 class Recognition{processLocally=false;constructor(){instances.push(this)}start(){this.started=true}abort(){this.aborted=true}}
 class Utterance{constructor(text){this.text=text}}
 const env={isSecureContext:true,SpeechRecognition:Recognition,SpeechSynthesisUtterance:Utterance,
  speechSynthesis:{getVoices:()=>[{lang:"en-US",localService:true},{lang:"ru-RU",localService:true}],speak:u=>spoken.push(u),cancel(){}}};
 const engine=createDeviceVoice(env,s=>states.push(s),v=>{drafts.push(v);return true});
 return {env,engine,states,instances,spoken,drafts};
}
test("unknown locale does not silently select English or start recognition",()=>{
 const f=fixture();f.engine.listen("hy");f.engine.speak("a","answer","hy");
 assert.equal(f.instances.length,0);assert.equal(f.spoken.length,0);
 assert.equal(localVoice(f.env.speechSynthesis.getVoices(),"hy"),null);
 assert.equal(f.states.at(-1).state,"unavailable");
});
test("speech refuses an insecure context",()=>{
 const f=fixture();f.env.isSecureContext=false;f.engine.speak("a","private answer","en");
 assert.equal(f.spoken.length,0);assert.equal(f.states.at(-1).state,"unavailable");
});
test("ignored voice assignment cannot invoke the default remote voice",()=>{
 const f=fixture();f.env.SpeechSynthesisUtterance=class{set voice(v){}get voice(){return {lang:"en-US",localService:false}}};
 f.engine.speak("a","private answer","en");assert.equal(f.spoken.length,0);assert.equal(f.states.at(-1).state,"unavailable");
});
test("result is discarded if local processing no longer reads back true",()=>{
 const f=fixture();f.engine.listen("ru");const r=f.instances[0];r.processLocally=false;
 r.onresult({results:[{isFinal:true,0:{transcript:"private"}}]});
 assert.deepEqual(f.drafts,[]);assert.equal(f.states.at(-1).state,"unavailable");
});
