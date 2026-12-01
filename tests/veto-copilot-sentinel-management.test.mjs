import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("COP-013A management and disabled publication source contract",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const panel=read("src/components/ai/sentinel-panel.tsx"),intent=read("src/components/charts/veto-copilot-watch-intent.tsx"),worker=read("services/veto_research/veto_research/continuous_market.py");
 for(const [condition,label] of [
 [panel.includes("if(managementOnly)return;"),"no create form handler"],
 [panel.includes('if(managementOnly&&action!=="sentinel_cancel")return;'),"only cancellation mutation"],
 [panel.includes("{!managementOnly&&<form"),"no create form"],
 [panel.includes("session.actor!==actorAtAdmission"),"actor binding"],
 [panel.includes("if(managementOnly){const latest=await auth(controller.signal)"),"read session recheck"],
 [panel.includes("(!(preset||managementOnly)||verified)"),"verified cancellation"],
 [intent.includes('managementOnly/></Suspense>'),"existing panel reused"],
 [intent.includes('manageAsset===null?'),"explicit asset"],
 [worker.includes("sentinel_observation_disabled symbol=%s observed_ms=%s"),"disabled log"],
 [worker.includes("with conn.transaction():")&&worker.includes("scenario_sentinel.publish(conn,result)"),"same savepoint publication"]
 ])assert.ok(condition,label);
});
