import test from "node:test";
import assert from "node:assert/strict";
import {normalizePR,collectMission} from "../github-intelligence.mjs";
import {readFileSync} from "node:fs";
const seed=JSON.parse(readFileSync(new URL("../recovery/mission-snapshot.json",import.meta.url),"utf8"));
test("no network without explicit token",async()=>{let called=false;await assert.rejects(collectMission(seed,{fetcher:async()=>{called=true}}));assert.equal(called,false)});
test("normalize only exact SHA CI",()=>{const row=seed.entries[0],sha="b".repeat(40),pr={number:row.pr,head:{repo:{full_name:seed.repository},ref:row.branch,sha},state:"open",draft:true,updated_at:seed.observedAt};const run={id:2,head_sha:sha,status:"completed",conclusion:"startup_failure",updated_at:seed.observedAt};const result=normalizePR(row,pr,{workflow_runs:[{...run,id:3,head_sha:row.sha},run]});assert.equal(result.ci.runId,2);assert.equal(normalizePR(row,pr,{}).ci,null);assert.throws(()=>normalizePR(row,{...pr,number:9999},{}))});
