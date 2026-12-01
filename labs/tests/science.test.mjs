import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {scienceProject,reviewProposal} from "../science.mjs";
const s=JSON.parse(readFileSync(new URL("../recovery/science-index.json",import.meta.url),"utf8"));
test("development benchmark cannot be promoted",()=>{const m=scienceProject(s);assert.equal(m.benchmark.cases,50);assert.equal(m.benchmark.modelRuns,0);assert.equal(m.qualityClaim,"NOT_ESTABLISHED");const x=structuredClone(s);x.benchmark.competitorScores={fake:100};assert.throws(()=>scienceProject(x))});
test("missing evidence or complete fixture cannot authorize execution",()=>{const m=scienceProject(s);assert.equal(reviewProposal(m,{}).missing.length,12);const p=Object.fromEntries(m.protocol.requiredFields.map(k=>[k,"fixture"]));assert.equal(reviewProposal(m,p).state,"HOLD");assert.equal(reviewProposal(m,p).executionAuthority,false)});
