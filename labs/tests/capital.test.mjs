import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {capitalProject,renderCapital} from "../capital.mjs";
const s=JSON.parse(readFileSync(new URL("../recovery/capital-index.json",import.meta.url),"utf8"));
test("historical rejections and no model performance claim",()=>{const m=capitalProject(s);assert.equal(m.failures.length,11);assert.ok(m.models.every(x=>x.weights===null&&x.modelScore===null));assert.equal(m.verifiedDiscoveries,0)});
test("reject forged ownership, valuation, trading or results",()=>{for(const change of [x=>x.ip[0].valuation=1,x=>x.models[0].modelScore=100,x=>x.experiments[0].liveAuthorized=true,x=>x.failures[0].status="APPROVED"]){const x=structuredClone(s);change(x);assert.throws(()=>capitalProject(x))}});
test("five read-only views",()=>{const m=capitalProject(s);for(const k of ["ip","models","library","experiments","failures"])assert.match(renderCapital(m,k,true),/Исторические доказательства/)});
