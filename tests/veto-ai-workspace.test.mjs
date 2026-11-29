import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
const source=readFileSync(new URL("../src/domain/veto-ai-workspace.ts",import.meta.url),"utf8");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const exports={};new Function("exports",compiled.outputText)(exports);
const {AI_SECTIONS,AI_SECTION_LABELS,aiSection,pilotSymbol}=exports;
test("only existing workspace sections are navigable",()=>{
 assert.deepEqual(AI_SECTIONS,["ask","market","sentinel","research","observatory"]);
 for(const s of AI_SECTIONS){assert.equal(aiSection(s),s);assert.ok(AI_SECTION_LABELS[s].ru);assert.ok(AI_SECTION_LABELS[s].en);}
 for(const s of ["trade","orders",null,{}])assert.equal(aiSection(s),"ask");
});
test("pilot scope accepts SOL without silently becoming BTC",()=>{
 for(const s of ["SOL","SOLUSDT"])assert.equal(pilotSymbol(s),"SOLUSDT");
 for(const s of ["ETH","ETHUSDT"])assert.equal(pilotSymbol(s),"ETHUSDT");
 for(const s of ["BTC","BTCUSDT",undefined])assert.equal(pilotSymbol(s),"BTCUSDT");
});
