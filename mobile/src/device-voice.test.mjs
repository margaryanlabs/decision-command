import test from "node:test";
import assert from "node:assert/strict";
import {localVoice,appendDictation,createDeviceVoice} from "./device-voice.mjs";
function fixture(){
 const states=[],drafts=[],instances=[],spoken=[];
 class Recognition{processLocally=false;constructor(){instances.push(this)}start(){this.started=true}abort(){this.aborted=true}}
 class Utterance{constructor(text){this.text=text}}
 const env={isSecureContext:true,SpeechRecognition:Recognition,SpeechSynthesisUtterance:Utterance,speechSynthesis:{getVoices:()=>[{lang:"ru-RU",localService:false},{lang:"en-US",localService:true},{lang:"ru-RU",localService:true}],speak:u=>spoken.push(u),cancel(){this.cancelled=true}}};
 const engine=createDeviceVoice(env,s=>states.push(s),v=>{drafts.push(v);return true});
 return {env,engine,states,drafts,instances,spoken};
}
test("local voice selection and bounded draft append",()=>{assert.equal(localVoice([{lang:"ru-RU",localService:false}],"ru"),null);assert.equal(appendDictation("BTC","analysis"),"BTC analysis");assert.equal(appendDictation("x".repeat(1600),"y"),null);assert.equal(appendDictation("BTC"," "),null)});
test("dictation requires local processing and never auto submits",()=>{const f=fixture();f.engine.listen("ru");const r=f.instances[0];assert.equal(r.processLocally,true);assert.equal(r.lang,"ru-RU");assert.equal(r.continuous,false);r.onstart();assert.equal(f.states.at(-1).state,"listening");r.onresult({resultIndex:0,results:[{isFinal:true,0:{transcript:"BTC анализ"}}]});assert.deepEqual(f.drafts,["BTC анализ"]);assert.equal(r.aborted,true);assert.equal(f.states.at(-1).state,"idle")});
test("unsupported local recognition refuses to start",()=>{const f=fixture();let started=false;f.env.SpeechRecognition=class{start(){started=true}};f.engine.listen("en");assert.equal(started,false);assert.equal(f.states.at(-1).state,"unavailable")});
test("cancel prevents late result and permission failures are explicit",()=>{const f=fixture();f.engine.listen("en");const r=f.instances[0];f.engine.stop();r.onresult({results:[{isFinal:true,0:{transcript:"late"}}]});assert.deepEqual(f.drafts,[]);f.engine.listen("en");f.instances[1].onerror({error:"not-allowed"});assert.equal(f.states.at(-1).state,"permission")});
test("speech only uses matching local voice, stop cancels and ignores late events",()=>{const f=fixture();f.engine.speak("a","answer","ru");const u=f.spoken[0];assert.equal(u.voice.localService,true);assert.equal(u.voice.lang,"ru-RU");u.onstart();assert.deepEqual(f.states.at(-1),{state:"speaking",id:"a"});f.engine.stop();assert.equal(f.env.speechSynthesis.cancelled,true);u.onend();assert.equal(f.states.at(-1).state,"idle");f.env.speechSynthesis.getVoices=()=>[{lang:"ru-RU",localService:false}];f.engine.speak("b","answer","ru");assert.equal(f.spoken.length,1);assert.equal(f.states.at(-1).state,"unavailable")});
