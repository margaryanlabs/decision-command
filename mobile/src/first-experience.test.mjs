import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const launchSource=readFileSync(new URL('../public/launch.js',import.meta.url),'utf8');
import {FIRST_EXPERIENCE_KEY,initialWelcome,nextWelcome,finishWelcome} from './first-experience.mjs';
const memory=()=>{const m=new Map();return {m,getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}};
test('first launch shows welcome; malformed marker cannot bypass it',()=>{const s=memory();assert.equal(initialWelcome(s),'intelligence');s.setItem(FIRST_EXPERIENCE_KEY,'true');assert.equal(initialWelcome(s),'intelligence')});
test('three scenes then access, no automatic transition',()=>{assert.equal(nextWelcome('intelligence'),'markets');assert.equal(nextWelcome('markets'),'continuity');assert.equal(nextWelcome('continuity'),'access');assert.equal(nextWelcome('access'),'access');assert.equal(nextWelcome('done'),'done')});
test('skip or guest completes device welcome without creating identity or balance',()=>{const s=memory();assert.deepEqual(finishWelcome(s,'guest','disabled'),{stage:'done',tab:'ai'});assert.equal(initialWelcome(s),'done');assert.deepEqual([...s.m],[[FIRST_EXPERIENCE_KEY,'complete']])});
test('sign in navigates only to existing enabled identity',()=>{const s=memory();for(const state of ['disabled','verified',null])assert.equal(finishWelcome(s,'sign-in',state),null);assert.equal(initialWelcome(s),'intelligence');assert.deepEqual(finishWelcome(s,'sign-in','signed-out'),{stage:'done',tab:'you'})});
test('storage denied is nonblocking and completion cannot grant trial or account',()=>{const s={getItem(){throw Error('denied')},setItem(){throw Error('denied')}};assert.equal(initialWelcome(s),'intelligence');assert.deepEqual(finishWelcome(s,'guest','signed-out'),{stage:'done',tab:'ai'});assert.equal(finishWelcome(s,'trial','signed-out'),null);assert.equal(finishWelcome(s,'register','signed-out'),null)});

// Static bootstrap executes under injected DOM/timer boundaries; no browser claim.
function launchHarness(run,storage={}){
 const listeners=new Map(),message={textContent:'Starting application…'},retry={hidden:true,textContent:'Try again'},theme={value:null,setAttribute(k,v){this.value=v}},shell={dataset:{launchState:'initializing'},removed:false,querySelector(k){return k.includes('message')?message:retry},remove(){this.removed=true}};
 const document={documentElement:{lang:'en',dataset:{}},getElementById:()=>shell,querySelector:()=>theme};
 const window={addEventListener(k,f){listeners.set(k,f)},removeEventListener(k){listeners.delete(k)}};
 let timer,cleared=false;
 run(document,window,{getItem:k=>storage[k]??null},f=>{timer=f;return 1},()=>{cleared=true});
 return {shell,message,retry,theme,document,window,listeners,timeout:()=>timer(),cleared:()=>cleared};
}
test('bootstrap removes immediately on real app readiness, with light and Russian preferences',()=>{
 const h=launchHarness(new Function('document','window','localStorage','setTimeout','clearTimeout',launchSource),{'veto-intelligence-appearance':'light','veto-mobile-visual-v1':'{"language":"ru"}'});
 assert.equal(h.document.documentElement.dataset.launchAppearance,'light');assert.equal(h.theme.value,'#F5F5F6');assert.equal(h.document.documentElement.lang,'ru');
 h.listeners.get('veto:app-ready')();assert.equal(h.shell.removed,true);assert.equal(h.cleared(),true);h.timeout();assert.equal(h.retry.hidden,true);
});
test('module failure or deadline shows retry; neither claims a completed boot',()=>{
 for(const trigger of [h=>h.listeners.get('error')({target:{tagName:'SCRIPT'}}),h=>h.timeout()]){
  const h=launchHarness(new Function('document','window','localStorage','setTimeout','clearTimeout',launchSource));trigger(h);assert.equal(h.shell.dataset.launchState,'recovery');assert.equal(h.retry.hidden,false);assert.equal(h.shell.removed,false);
  h.listeners.get('veto:app-ready')();assert.equal(h.shell.removed,true);
 }
});
test('unrelated image failure is not a module failure',()=>{
 const h=launchHarness(new Function('document','window','localStorage','setTimeout','clearTimeout',launchSource));h.listeners.get('error')({target:{tagName:'IMG'}});assert.equal(h.retry.hidden,true);
});
