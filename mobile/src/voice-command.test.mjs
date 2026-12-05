import test from "node:test";
import assert from "node:assert/strict";
import {proposeVoiceCommand,confirmVoiceCommand} from "./voice-command.mjs";
const key="session:1:dialogue:2";
test("explicit bilingual local commands only",()=>{
 for(const [text,locale,type,enabled] of [
  ["VETO, enable deep research.","en","research_mode",true],
  ["VETO disable deep research","en","research_mode",false],
  ["Вето, включи глубокое исследование!","ru","research_mode",true],
  ["Вето выключи глубокое исследование","ru","research_mode",false],
  ["VETO expand composer","en","composer_size",true],
  ["VETO collapse composer","en","composer_size",false],
  ["Вето разверни поле ввода","ru","composer_size",true],
  ["Вето сверни поле ввода","ru","composer_size",false]]){
   const p=proposeVoiceCommand(text,locale,key);assert.ok(Object.isFrozen(p));
   assert.deepEqual(confirmVoiceCommand(p,text,locale,key,true),{type,enabled});
 }
});
test("ordinary questions, negation, multiple commands and trade instructions are not commands",()=>{
 for(const text of ["enable deep research","VETO don't enable deep research","VETO enable deep research and buy BTC","VETO buy BTC","VETO enable deep research?","VETO enable deep research\n", "VETO enable deep research; VETO collapse composer", "constructor"])
  assert.equal(proposeVoiceCommand(text,"en",key),null);
 assert.equal(proposeVoiceCommand("VETO enable deep research","hy",key),null);
 assert.equal(proposeVoiceCommand("VETO enable deep research","en",""),null);
});
test("explicit approval and matching current draft, locale and scope are required",()=>{
 const text="VETO enable deep research",p=proposeVoiceCommand(text,"en",key);
 assert.equal(confirmVoiceCommand(p,text,"en",key,false),null);
 assert.equal(confirmVoiceCommand(p,text,"en",key,"true"),null);
 assert.equal(confirmVoiceCommand(p,text,"en",key+":changed",true),null);
 assert.equal(confirmVoiceCommand(p,"VETO disable deep research","en",key,true),null);
 assert.equal(confirmVoiceCommand(p,text,"ru",key,true),null);
 assert.equal(confirmVoiceCommand({...p,enabled:false},text,"en",key,true),null);
 assert.equal(confirmVoiceCommand({...p,trade:true},text,"en",key,true),null);
 assert.deepEqual(confirmVoiceCommand(p,text,"en",key,true),{type:"research_mode",enabled:true});
});
