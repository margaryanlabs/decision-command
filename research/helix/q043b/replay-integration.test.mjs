// Synthetic full-pipeline regressions only. No source authenticity or alpha claim.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verify} from './verify.mjs';
import {replaySession} from '../q010e/replay.mjs';
const symbol='BTCUSDT',session='synthetic-q043b',startedAt=10000,endedAt=12000;
const row=(kind,receivedAt,data)=>({kind,symbol,session,receivedAt,data});
const depth=(t,U,u,pu,b=[],a=[])=>row('depth',t,{e:'depthUpdate',s:symbol,st:1,E:t,T:t,U,u,pu,b,a});
const trade=(t,id)=>row('aggTrade',t,{e:'aggTrade',s:symbol,st:1,E:t,T:t,a:id,p:'101',q:'1',m:false});
const fixture=()=>[row('snapshot',10000,{lastUpdateId:100,E:10000,T:10000,bids:[['100','2']],asks:[['101','2']]}),depth(10100,100,100,99),trade(10200,50),depth(11200,101,101,100,[],[['101','0'],['102','2']]),trade(11300,51)];
function admit(rows){const raw=Buffer.from(rows.map(x=>JSON.stringify(x)).join('\n')+'\n');const m={schema:'helix.forward-observation.v1',symbol,session,startedAt,endedAt,firstAt:rows[0].receivedAt,lastAt:rows.at(-1).receivedAt,count:rows.length,bytes:raw.length,bytesWritten:raw.length,sha256:createHash('sha256').update(raw).digest('hex'),eligible:true,classification:'FORWARD_OBSERVATION_CANDIDATE',reason:'DURATION_LIMIT',bothSocketsOpened:true,replayStatus:'RESEARCH_ONLY',paperAuthorized:false,liveAuthorized:false};return verify(raw,m,replaySession);}
test('complete synthetic capture passes real replay, never authorizes trading',()=>{const rows=fixture(),r=admit(rows);assert.equal(r.status,'INTEGRITY_PASS_RESEARCH_ONLY');assert.equal(r.sourceAuthenticityProven,false);assert.equal(r.alphaAuthorized,false);assert.equal(r.liveAuthorized,false);assert.equal(r.paperAuthorized,false);const replay=replaySession(rows,symbol);assert.equal(replay.features.length,2);assert.equal(replay.features[0].preMid,100.5);assert.equal(replay.labels.find(l=>l.featureId===50&&l.horizonMs===1000).quoteTime,11200);assert.equal(replay.labels.find(l=>l.featureId===50&&l.horizonMs===30000).observedAt,null);});
for(const [name,mutate,reason] of [
 ['depth sequence gap',r=>{r[3].data.pu=99;},'SEQUENCE_GAP'],
 ['trade sequence gap',r=>{r[4].data.a=52;},'TRADE_GAP_OR_REGRESSION'],
 ['crossed book',r=>{r[3].data.b=[['103','1']];},'CROSSED_BOOK'],
 ['bridge gap',r=>{r[1].data.U=101;r[1].data.u=101;r[1].data.pu=100;},'BRIDGE_GAP'],
 ['future trade clock',r=>{r[2].data.T=11000;r[2].data.E=11000;},'INVALID_AGG_TRADE'],
 ['conflicting duplicate depth',r=>{r[3].data.u=100;r[3].data.U=100;r[3].data.pu=99;},'CONFLICTING_DEPTH_ID']
])test(name+' is vetoed despite matching digest',()=>{const rows=fixture();mutate(rows);assert.equal(replaySession(rows,symbol).reason,reason);assert.equal(admit(rows).reason,'REPLAY_INTEGRITY');});
