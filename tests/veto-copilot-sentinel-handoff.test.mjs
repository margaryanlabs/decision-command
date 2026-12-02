import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseSnapshot,draftFor,CreationKey,HOUR} from "../src/domain/veto-ai-sentinel.ts";
import {parseWatchInstruction} from "../src/domain/veto-copilot-watch-intent.mjs";

test("COP-011A canonical server admission contract",()=>{
 const observed=Math.floor(1800000000000/HOUR)*HOUR,now=observed+1000,actor="22000000-0000-4000-8000-000000000022";
 const hash="a".repeat(64),raw={version:"sentinel-watch-v1",delivery:"IN_APP_READ_ONLY",now_ms:now,monitoring_enabled:true,anchor:{symbol:"BTCUSDT",observed_ms:observed,evidence_id:hash,close_price:69000},watches:[]};
 const parsed=parseWatchInstruction("Watch BTC on Binance.US Spot 1h for 6 hours: close above 70000; cancel below 68000");
 assert.equal(parsed.status,"DRAFT_ONLY");
 const i=parsed.intent,snapshot=parseSnapshot(raw,i.symbol,actor,now);
 assert.ok(snapshot);
 const draft=draftFor(snapshot,i.symbol,i.direction,String(i.confirmation),String(i.invalidation),String(i.hours),now);
 assert.deepEqual(draft,{symbol:"BTCUSDT",direction:"UP",confirmation:70000,invalidation:68000,hours:6,anchor_evidence_id:hash});
 assert.equal(draftFor(snapshot,i.symbol,i.direction,"68001","68000","6",now),null);
 assert.equal(draftFor(snapshot,i.symbol,i.direction,"70000","68000","6",observed+HOUR),null);
 assert.equal(draftFor({...snapshot,monitoring_enabled:false},i.symbol,i.direction,"70000","68000","6",now),null);
 assert.equal(parseSnapshot({...raw,anchor:{...raw.anchor,symbol:"ETHUSDT"}},i.symbol,actor,now),null);
 assert.equal(parseSnapshot({...raw,delivery:"PUSH"},i.symbol,actor,now),null);
 const key=new CreationKey();assert.equal(key.forDraft(draft,()=>"one"),"one");assert.equal(key.forDraft(draft,()=>"two"),"one");
});
test("COP-011A existing Sentinel transport and explicit user admission",()=>{
 const panel=readFileSync(new URL("../src/components/ai/sentinel-panel.tsx",import.meta.url),"utf8");
 const intent=readFileSync(new URL("../src/components/charts/veto-copilot-watch-intent.tsx",import.meta.url),"utf8");
 for(const [condition,label] of [
 [panel.includes('draftFor(snapshot,symbol,dir,confirmation,invalidation,hours,Date.now())'),"canonical fresh anchor"],
 [panel.includes('session.actor!==actorAtAdmission')&&panel.includes('session.actor!==presetActor.current'),"actor fencing"],
 [panel.includes('setRetired(true)')&&panel.includes('presetActor.current'),"retire on identity change"],
 [panel.includes('preset.confirmation!==current.confirmation')&&panel.includes('preset.hours!==current.hours'),"exact draft equality"],
 [panel.includes('attemptLock.current=true;setAttempted(true)'),"single explicit attempt"],
 [panel.includes('key.current.forDraft(current,()=>crypto.randomUUID())'),"existing idempotency"],
 [panel.includes('parseSnapshot(await response.json(),symbol,session.actor,time)'),"existing receipt parser"],
 [panel.includes('mutate("sentinel_cancel",{watch_id:w.id})'),"existing cancel"],
 [panel.includes('Admission flags and stored status do not prove worker liveness'),"honest worker status"],
 [intent.includes('current&&connect&&<Suspense')&&intent.includes('preset={current.intent}'),"explicit handoff"],
 [intent.includes('setConnect(false)')&&intent.includes('[review,scopeKey]'),"context invalidation"],
 [!intent.includes('fetch('),"no parallel transport"]
 ])assert.ok(condition,label);
});
