import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {recomputeEvent,dailyInterval,prepareIndependentReview} from './inference.mjs';
const day=86400000,t=Date.UTC(2027,0,1),hash=s=>createHash('sha256').update(s).digest('hex');
const p={schema:'helix.prospective-plan.v2',startToleranceMs:1000,id:'fixture',symbol:'BTCUSDT',hypothesis:'FLOW_ALIGNMENT',codeCommit:'a'.repeat(40),costModelHash:hash('cost'),developmentEvidenceHash:hash('evidence'),developmentHashes:Array.from({length:10},(_,i)=>hash('dev'+i)),reviewerId:'fixture-reviewer',lockedAt:t-day,startDay:t,days:90,offsetMs:0,durationMs:60000,developmentGatePassed:true};
function event(signalAt,exitPrice=101,side=1){const entryPrice=100,qty=1,gross=side*qty*(exitPrice-entryPrice),turnover=qty*(entryPrice+exitPrice);return {status:'QUOTE_PROXY',signalAt,entryAt:signalAt+250,exitAt:signalAt+5250,side,entryPrice,exitPrice,qty,grossBps:gross*100,costs:[5,10].map(bps=>({bps,netBps:(gross-turnover*bps/10000)*100}))};}
function build(change=x=>x,n=90){let prev=hash(JSON.stringify(p));return Array.from({length:n},(_,i)=>{const scheduledAt=t+i*day;const capture={classification:'LOCAL_REPLAY_INTEGRITY_ONLY',symbol:p.symbol,session:'s'+i,rawHash:hash('raw'+i),manifestHash:hash('manifest'+i),start:scheduledAt,end:scheduledAt+60000,events:i%9===0?[]:[event(scheduledAt,101+i%3*.1),event(scheduledAt+10000,101+i%3*.1)]};const body=change({index:i,scheduledAt,planHash:hash(JSON.stringify(p)),previousHash:prev,outcome:'CAPTURED',recordedAt:scheduledAt+62000,capture},i);prev=hash(JSON.stringify(body));return {...body,entryHash:prev};});}
const run=(entries=build(),asOf=t+90*day)=>prepareIndependentReview(p,entries,asOf);
test('long event arithmetic',()=>{const r=recomputeEvent(event(t));assert.ok(Math.abs(r.base-89.95)<1e-9);assert.ok(Math.abs(r.stress-79.9)<1e-9);});
test('short event arithmetic',()=>assert.ok(recomputeEvent(event(t,99,-1)).stress>0));
test('fabricated economics veto',()=>{const e=event(t);e.costs[1].netBps+=1;assert.equal(recomputeEvent(e),null);});
test('gross mismatch veto',()=>assert.equal(recomputeEvent({...event(t),grossBps:999}),null));
test('size and direction veto',()=>{assert.equal(recomputeEvent({...event(t),qty:2}),null);assert.equal(recomputeEvent({...event(t),side:0}),null);});
test('deterministic bootstrap with zero days',()=>{const a=Array.from({length:90},(_,i)=>i%9?10:0),r=dailyInterval(a);assert.deepEqual(r,dailyInterval(a));assert.equal(r.days,90);assert.equal(r.familySize,6);assert.equal(r.replicates,10000);assert.equal(r.meanDailyBps,800/90);});
test('degenerate or insufficient inputs cannot produce inference',()=>{assert.equal(dailyInterval(Array(90).fill(1)),null);assert.equal(dailyInterval(Array(89).fill(1)),null);assert.equal(dailyInterval(Array.from({length:90},(_,i)=>i===0?Infinity:i)),null);});
test('complete synthetic ledger remains WAIT with zero days retained',()=>{const r=run();assert.equal(r.reason,'DIAGNOSTIC_CLEARS_EXTERNAL_REVIEW_REQUIRED');assert.equal(r.completedEvents,160);assert.equal(r.zeroEventDays,10);assert.equal(r.status,'WAIT');for(const k of ['sourceVerified','independentValidation','actualCostsVerified','drawdownVerified','paperAuthorized','liveAuthorized'])assert.equal(r[k],false);assert.equal(r.probability,null);});
test('rehashed fabricated costs still veto',()=>{const r=run(build((x,i)=>{if(i===1)x.capture.events[0].costs[1].netBps+=1;return x;}));assert.equal(r.reason,'EVENT_ARITHMETIC_VETO');});
test('negative economics stays vetoed',()=>{const r=run(build(x=>{x.capture.events=x.capture.events.map(e=>event(e.signalAt,99));return x;}));assert.equal(r.reason,'ECONOMIC_OR_INFERENCE_VETO');assert.equal(r.diagnosticClears,false);});
test('missing day blocks inference',()=>assert.equal(run(build(x=>x,89)).reason,'MISSING_OR_PREMATURE_DAILY_RECEIPT'));
test('incomplete experiment exposes no inference',()=>{const r=run(build(x=>x,1),t+62000);assert.equal(r.reason,'EXPERIMENT_NOT_COMPLETE');assert.equal(r.stress,undefined);});
test('failed session blocks inference',()=>assert.equal(run(build((x,i)=>i?x:{...x,outcome:'FAILED',reason:'network',capture:null})).reason,'INSUFFICIENT_COMPLETE_EVIDENCE'));
