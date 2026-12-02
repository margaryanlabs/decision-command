import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {operationsProject,auditRoute,requireAudit,renderOperations} from "../operations.mjs";
const s=JSON.parse(readFileSync(new URL("../recovery/operations-ledger.json",import.meta.url),"utf8"));
test("tasks and preview remain hold",()=>{const m=operationsProject(s);assert.equal(m.tasks.length,32);assert.equal(m.tasks.at(-1).id,"LABS-032");assert.equal(auditRoute("/api/world"),"WORLD");assert.equal(auditRoute("/api/edge"),"EDGE");assert.equal(auditRoute("/api/verification"),"VERIFICATION");assert.equal(auditRoute("/api/genome"),"GENOME");assert.equal(m.gates.length,10);assert.equal(m.previewStatus,"HOLD");assert.equal(m.previewAuthority,false);assert.match(renderOperations(m,true,true),/Безопасность/)});
test("reject dependency cycle and fake readiness",()=>{for(const change of [x=>x.tasks[0].dependencies=["LABS-003"],x=>x.gates[0].state="PASS",x=>x.previewAuthority=true]){const x=structuredClone(s);change(x);assert.throws(()=>operationsProject(x))}});
test("audit allowlisted fields and mandatory positive ack",async()=>{const e={event:"LABS_ACCESS",route:"SECURITY",status:200,at:"2026-12-01T00:00:00Z"};assert.equal(auditRoute("/technologies/private-id"),"TECHNOLOGY");assert.equal(await requireAudit(async()=>true,e),true);assert.equal(await requireAudit(async()=>undefined,e),false);assert.equal(await requireAudit(null,e),false);assert.equal(await requireAudit(async()=>true,{...e,token:"secret"}),false)});
