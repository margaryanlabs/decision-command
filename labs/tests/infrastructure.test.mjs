import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {infrastructureProject,renderInfra} from "../infrastructure.mjs";
const s=JSON.parse(readFileSync(new URL("../recovery/render-snapshot.json",import.meta.url),"utf8"));
test("exact candidate mismatch and HOLD",()=>{const m=infrastructureProject(s);assert.equal(m.services.length,81);assert.equal(m.manifest.status,"HOLD");assert.ok(m.manifest.blockers.includes("NODE_QA_BUILD_FAILED"));assert.equal(m.manifest.pythonQA.live.sha,m.manifest.candidateSha);assert.notEqual(m.manifest.productionLive.sha,m.manifest.candidateSha);assert.equal(m.actualTotalCost,null);assert.equal(m.manifest.rollbackTarget,null)});
test("invalid data and authority rejected",()=>{for(const mutate of [x=>x.writeAuthority=true,x=>x.services.push(x.services[0]),x=>x.deploys[0].sha="bad",x=>x.services[0].actualCost=0,x=>x.candidate.nodeQA=x.candidate.pythonQA]){const x=structuredClone(s);mutate(x);assert.throws(()=>infrastructureProject(x));}});
test("render source labels and hold",()=>{const m=infrastructureProject(s);assert.match(renderInfra(m,true,true),/Блокеры релиза/);assert.match(renderInfra(m,false,false),/RESERVED/)});
