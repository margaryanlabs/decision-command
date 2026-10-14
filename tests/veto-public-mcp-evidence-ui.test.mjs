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
 assert.match(component,/isLiveExchangePrice|liveExchangeQuoteVerified/);
 assert.doesNotMatch(component,/setInterval\s*\(|window\.localStorage|sessionStorage|privateKey|placeOrder|apiKey/);
});
test("backend public MCP evidence accepts only whitelisted symbols at pinned own-domain endpoint",()=>{
 assert.match(bridge,/target==="asset_evidence"/);
 assert.match(bridge,/VETO_READOUT_SYMBOLS\.includes\(symbol\)/);
 assert.match(bridge,/BASE\+"\/api\/veto-public-readout\?symbol="\+symbol/);
 assert.doesNotMatch(bridge,/headers:\{[^}]*Authorization/i);
 assert.match(selfTest,/"veto_public_asset_evidence"/);
});
