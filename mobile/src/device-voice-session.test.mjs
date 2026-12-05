import test from "node:test";
import assert from "node:assert/strict";
import {createDeviceVoice} from "./device-voice.mjs";
function fixture(onEmit=()=>{}){
 const states=[],instances=[],spoken=[],drafts=[];
 class Recognition{processLocally=false;constructor(){instances.push(this)}start(){this.started=true}abort(){this.aborted=true}}
 class Utterance{constructor(text){this.text=text}}
 const env={isSecureContext:true,SpeechRecognition:Recognition,SpeechSynthesisUtterance:Utterance,
  speechSynthesis:{getVoices:()=>[{lang:"en-US",localService:true}],speak:u=>spoken.push(u),cancel(){}}};
 const engine=createDeviceVoice(env,s=>{states.push(s);onEmit(s,engine)},v=>{drafts.push(v);return true});
 return {engine,states,instances,spoken,drafts};
}
test("a superseded dialogue cannot receive a late transcript",()=>{
 let current=true;const f=fixture();f.engine.listen("en",()=>current);const r=f.instances[0];
 current=false;r.onresult({results:[{isFinal:true,0:{transcript:"private"}}]});
 assert.deepEqual(f.drafts,[]);assert.equal(r.aborted,true);
});
test("a synchronous stop during starting cannot start microphone or speech",()=>{
 const f=fixture((s,e)=>{if(["starting","speech-starting"].includes(s.state))e.stop()});
 f.engine.listen("en");f.engine.speak("a","answer","en");
 assert.notEqual(f.instances[0].started,true);assert.equal(f.spoken.length,0);
});
test("invalid or throwing scope rejects start; valid scope still works",()=>{
 const f=fixture();f.engine.listen("en",()=>{throw Error("expired")});assert.notEqual(f.instances[0].started,true);
 f.engine.speak("a","private answer","en",()=>false);assert.equal(f.spoken.length,0);
 f.engine.listen("en",()=>true);assert.equal(f.instances[1].started,true);
 f.instances[1].onresult({results:[{isFinal:true,0:{transcript:"BTC"}}]});assert.deepEqual(f.drafts,["BTC"]);
});
