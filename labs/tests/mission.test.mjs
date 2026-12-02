import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {missionProject,renderMission} from "../mission.mjs";
const s=JSON.parse(readFileSync(new URL("../recovery/mission-snapshot.json",import.meta.url),"utf8"));
test("selected observed sources, no release authority",()=>{const m=missionProject(s);assert.equal(m.entries.length,16);assert.equal(m.entries.filter(x=>x.ciState==="CI_STARTUP_FAILURE").length,5);assert.ok(m.entries.every(x=>x.productionSha===null&&x.commercialReadiness==="NOT_VERIFIED"));});
test("reject altered provenance and authority",()=>{for(const mutate of [x=>x.releaseAuthority=true,x=>x.entries.push(x.entries[0]),x=>x.entries[0].ci.headSha="0".repeat(40)]){const x=structuredClone(s);mutate(x);assert.throws(()=>missionProject(x));}});
test("safe bilingual rendering",()=>{const x=structuredClone(s);x.entries[0].name="<script>alert(1)</script>";const m=missionProject(x);assert.ok(renderMission(m,true).includes("Оперативный штаб"));assert.ok(!renderMission(m,false).includes("<script>"));});
