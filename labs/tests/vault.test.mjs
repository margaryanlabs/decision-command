import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {vaultProject,checkUsage,renderVault} from "../vault.mjs";
const s=JSON.parse(readFileSync(new URL("../recovery/vault-index.json",import.meta.url),"utf8"));
test("historical data metadata only",()=>{const m=vaultProject(s);assert.equal(m.datasets.length,3);assert.equal(m.datasets.reduce((a,x)=>a+x.observations,0),2997);assert.ok(m.datasets.every(x=>!x.contentVerified&&!x.usageAuthority));assert.equal(m.rawStorageConfigured,false)});
test("deny all data use except catalog metadata",()=>{const m=vaultProject(s);for(const x of m.datasets){for(const p of ["RESEARCH_COMPUTE","MODEL_TRAINING","REDISTRIBUTION","COMMERCIAL_USE","EXPORT_RAW","unknown"])assert.equal(checkUsage(m,x.id,p).allowed,false);assert.equal(checkUsage(m,x.id,"CATALOG_METADATA").allowed,true)}assert.equal(checkUsage(m,"unknown","CATALOG_METADATA").allowed,false)});
test("reject forged rights or scientific evidence",()=>{for(const mutate of [x=>x.rights[0].permittedUses=["MODEL_TRAINING"],x=>x.datasets[0].contentVerified=true,x=>x.knowledge[0].verifiedDiscovery=true,x=>x.datasets[0].source.blobSha="bad"]){const x=structuredClone(s);mutate(x);assert.throws(()=>vaultProject(x))}});
test("render actual limitations",()=>{const m=vaultProject(s);assert.match(renderVault(m,"data",true),/CONTENT NOT VERIFIED/);assert.match(renderVault(m,"rights",false),/BLOCKED/)});
