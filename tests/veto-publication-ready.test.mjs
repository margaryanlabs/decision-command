import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const get=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const setup=get("src/components/public/veto-mcp-setup.tsx");
const plugin=get("src/routes/plugin.tsx");
const support=get("src/routes/plugin_.support.tsx");
const terms=get("src/routes/plugin_.terms.tsx");
const smoke=get("scripts/veto-mcp-smoke.mjs");
const kit=get("docs/VETO_CHATGPT_PUBLICATION_READINESS.md");

test("VETO website provides an honest, manual ChatGPT remote MCP connection path",()=>{
 assert.match(setup,/veto-decision-command\.vercel\.app\/mcp/);
 assert.match(setup,/chatgpt\.com\/plugins/);
 assert.match(setup,/Scan Tools/);
 assert.match(setup,/11 read-only actions/);
 assert.match(setup,/requires its own initial MCP-backed package/);
 assert.match(setup,/navigator\.clipboard\.writeText/);
 assert.doesNotMatch(setup,/\bfetch\s*\(|\bplaceOrder\s*\(|\bauthorize\s*\(|\bconnectAccount\s*\(/);
 assert.match(plugin,/VetoMcpSetup/);
 assert.match(plugin,/<VetoMcpSetup\s*\/>/);
});
test("updated support and terms accurately describe the plugin boundaries",()=>{
 assert.match(support,/skills-only/);
 assert.match(support,/already-existing skills-only plugin is not supported/);
 assert.match(support,/verified individual or business identity/);
 assert.match(terms,/Optional fee or slippage estimates/);
 assert.match(terms,/Hypothetical calculations never capture actual exchange execution/);
});
test("public submission reviewer kit includes actual required cases and identity gate",()=>{
 assert.match(kit,/five expected positives/i);
 assert.match(kit,/three expected negatives/i);
 assert.match(kit,/Apps Management Write/);
 assert.match(kit,/business verification/);
 assert.match(kit,/separate review/i);
 assert.match(kit,/plugin\.support|plugin\/support/);
 assert.match(kit,/veto-decision-command\.vercel\.app\/plugin\/privacy/);
});
test("live MCP smoke cannot execute orders, leak tokens or accept arbitrary redirect URLs",()=>{
 assert.match(smoke,/tools\/list/);
 assert.match(smoke,/veto_public_model_readout/);
 assert.match(smoke,/veto_trade_risk_preview/);
 assert.match(smoke,/NON_READONLY_TOOLS/);
 assert.match(smoke,/redirect:"error"/);
 assert.match(smoke,/EXPECTED_URL/);
 assert.doesNotMatch(smoke,/apiKey|privateKey|seedPhrase|Authorization:/);
});
