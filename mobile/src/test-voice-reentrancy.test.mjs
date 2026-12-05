import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeviceVoice} from './device-voice.mjs';
function fixture(accept=()=>true){
 const instances=[], spoken=[], states=[], drafts=[];
 class Recognition{processLocally=false;constructor(){instances.push(this)}start(){this.started=true}abort(){this.aborted=true}}
 class Utterance{constructor(text){this.text=text}}
 const env={isSecureContext:true,SpeechRecognition:Recognition,SpeechSynthesisUtterance:Utterance,
  speechSynthesis:{getVoices:()=>[{lang:'en-US',localService:true}],speak:u=>spoken.push(u),cancel(){}}};
 const engine=createDeviceVoice(env,s=>states.push(s),v=>{drafts.push(v);return accept(v)});
 return {engine,instances,spoken,states,drafts};
}
const result={results:[{isFinal:true,0:{transcript:'private'}}]};
test('scope callback cancelling microphone start cannot start old recognition',()=>{
 const f=fixture();f.engine.listen('en',()=>{f.engine.stop();return true});
 assert.notEqual(f.instances[0].started,true);
});
test('scope callback cancelling speech start cannot play old utterance',()=>{
 const f=fixture();f.engine.speak('a','private','en',()=>{f.engine.stop();return true});
 assert.equal(f.spoken.length,0);
});
test('scope callback superseding recognition during result cannot append old transcript',()=>{
 const f=fixture();let first=true;
 f.engine.listen('en',()=>{if(first){first=false;return true;}f.engine.listen('en');return true});
 f.instances[0].onresult(result);
 assert.deepEqual(f.drafts,[]);assert.equal(f.instances[1].aborted,undefined);assert.equal(f.instances[1].started,true);
});
test('current scope still admits exactly one local transcript',()=>{
 const f=fixture();f.engine.listen('en',()=>true);f.instances[0].onresult(result);f.instances[0].onresult(result);
 assert.deepEqual(f.drafts,['private']);assert.equal(f.states.at(-1).state,'idle');
});
