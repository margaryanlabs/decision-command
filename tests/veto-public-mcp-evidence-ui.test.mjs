import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const plugin=readFileSync(new URL("../src/routes/plugin.tsx",import.meta.url),"utf8");
const component=readFileSync(new URL("../src/components/public/veto-public-asset-evidence.tsx",import.meta.url),"utf8");
const bridge=readFileSync(new URL("../src/routes/mcp.ts",import.meta.url),"utf8");
const selfTest=readFileSync(new URL("../src/domain/veto-mcp-self-test.ts",import.meta.url),"utf8");

test("existing plugin page now displays a source-backed, manual-read asset evidence panel",()=>{
 assert.match(plugin,/VetoPublicAssetEvidence/);
 assert.match(plugin,/<VetoPublicAssetEvidence\s*\/>/);
 assert.match(component,/\/api\/veto-public-readout\?symbol=/);
 assert.match(component,/credentials:"omit"/);
 assert.match(component,/cache:"no-store"/);
 assert.match(component,/Read evidence/);
 assert.match(component,/snapshotExpired/);
 assert.match(component,/checked\+15_000/);
 assert.match(component,/row\.expiresAt/);
 assert.match(component,/previously displayed model actions have been hidden/i);
 assert.match(component,/isLiveExchangePrice|liveExchangeQuoteVerified/);
 assert.doesNotMatch(component,/setInterval\s*\(|window\.localStorage|sessionStorage|privateKey|placeOrder|apiKey/);
});
test("backend public MCP evidence shares the validated, fixed public read-model service",()=>{
 assert.match(bridge,/target==="readout"/);
 assert.match(bridge,/fetchVetoPublicReadout\(symbol\?\?\"\"\)/);
 assert.match(bridge,/fetchVetoPublicReadout/);
 assert.doesNotMatch(bridge,/headers:\{[^}]*Authorization/i);
 assert.match(selfTest,/"veto_public_model_readout"/);
});

test("public evidence UX explains observed WHY WAIT but never suggests executable BUY or SELL",()=>{
 assert.match(component,/Observed modeled edge did not clear the required cost and risk hurdle/);
 assert.match(component,/row\.observedNetEdgeBps<row\.requiredEdgeBps/);
 assert.match(component,/Published reason codes/);
 assert.match(component,/What would trigger reassessment/);
 assert.match(component,/row\.reevaluateWhen/);
 assert.match(component,/row\.expiresAt/);
 assert.match(component,/!snapshotExpired/);
 assert.match(component,/Not executable/);
});
test("mobile evidence handoff is manual, source-dated and refuses expired observations",()=>{
 assert.match(component,/Copy dated VETO evidence for ChatGPT/);
 assert.match(component,/navigator\.clipboard\.writeText\(text\)/);
 assert.match(component,/Date\.parse\(row\.expiresAt\)<=Date\.now\(\)/);
 assert.match(component,/setSnapshotExpired\(true\)/);
 assert.match(component,/It does not send anything to ChatGPT/);
 assert.match(component,/Paste into ChatGPT yourself/);
 assert.match(component,/api\/veto-public-readout\?symbol=/);
 assert.doesNotMatch(component,/window\.localStorage|sessionStorage|setInterval|privateKey|placeOrder/);
});

test("plugin version stays aligned and live MCP stages are not left green after expiry",()=>{
 const diagnostic=readFileSync(new URL("../src/components/public/veto-plugin-mcp-diagnostics.tsx",import.meta.url),"utf8");
 assert.match(plugin,/Version 0\.9\.7/);
 assert.doesNotMatch(plugin,/Version 0\.9\.4/);
 assert.match(diagnostic,/result\.pipelineCheckedAt/);
 assert.match(diagnostic,/Date\.parse\(result\.pipelineCheckedAt\)\+15_000/);
 assert.match(diagnostic,/setPipelineExpired\(true\)/);
 assert.match(diagnostic,/result\.pipelineIssues\.map/);
 assert.match(diagnostic,/stageName\[issue\.stage\]/);
 assert.match(diagnostic,/result\.healthAsOf\)\+15_000/);
 assert.match(diagnostic,/Snapshot expired — refresh required/);
 assert.match(diagnostic,/not exchange prices or permission to trade/);
 assert.doesNotMatch(diagnostic,/setInterval|localStorage|sessionStorage|placeOrder/);
});
