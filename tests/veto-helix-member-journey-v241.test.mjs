import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=p=>readFileSync(p,"utf8");
const route=source("src/routes/helix-private.tsx");
const journey=source("src/components/charts/veto-helix-member-journey-v241.tsx");
const css=source("src/components/charts/veto-helix-member-journey-v241.css");

test("V241 reuses account-owned HELIX access, not a local billing flag",()=>{
 const api=source("src/routes/api.helix-access.ts");
 for(const marker of [
   'fetch("/api/helix-access"',
   'Authorization: "Bearer " + identity.token',
   'credentials: "same-origin"',
   'cache: "no-store"',
   'result["source"] !== "HELIX_OWNER_SERVER_ACCESS"',
   'result["liveOrderAuthorized"] !== false',
   'typeof result["helixGranted"] !== "boolean"',
   'verdict?.owner === identity.owner && verdict.token === identity.token',
 ]) assert.ok(journey.includes(marker),"missing owner-grant contract: "+marker);
 assert.match(api,/verifyVetoChartsUser\(request\)/);
 assert.match(api,/checkHelixPrivateAccess\(owner.id\)/);
 assert.match(api,/liveOrderAuthorized:false/);
 assert.doesNotMatch(journey,/localStorage|sessionStorage|mockedTier|setHelixGranted\(/);
});

test("V241 preserves the old operator cockpit in all access states",()=>{
 assert.match(route,/const \{ view = "overview", mode = "live" \}/);
 assert.match(route,/<HelixMembershipProvider>/);
 assert.match(route,/<\/HelixMembershipProvider>/);
 assert.match(route,/<VetoHelixMemberJourney ru=\{ru\} placement="hero"\/>/);
 assert.match(route,/<VetoHelixMemberJourney ru=\{ru\} placement="overview"\/>/);
 assert.match(route,/<VetoHelixMemberJourney ru=\{ru\} placement="discover"\/>/);
 assert.match(route,/<VetoLiveWorkspace ru=\{ru\} helix positionsOnly=\{view === "positions"\}\/>/);
 assert.match(route,/<VetoHelixVenues ru=\{ru\}\/>/);
 assert.match(route,/<VetoLiveBotControls ru=\{ru\} helix focusRisk\/>/);
 assert.match(route,/<Ledger ru=\{ru\} view=\{view\}\/>/);
 assert.doesNotMatch(route,/<VetoHelixMemberGate ru=\{ru\}>/);
 assert.doesNotMatch(route,/HELIX \/ RESEARCH EXPLORER/);
});

test("Explicit product states are truthful and cannot trigger trades",()=>{
 for(const status of ["member","nonmember","visitor","checking","unavailable"])
   assert.ok(journey.includes('"' + status + '"'),"missing status: "+status);
 assert.match(journey,/Your account has no confirmed HELIX access/);
 assert.match(journey,/Account and trading permissions are not inferred/);
 assert.match(journey,/Your private command workspace is available/);
 assert.match(journey,/view:"exchanges",mode:"live"/);
 assert.match(journey,/view:"risk",mode:"live"/);
 assert.match(journey,/view:"positions",mode:"live"/);
 assert.doesNotMatch(journey,/bot-start|execute-mainnet-pilot|submitChartsSpotIntent|method:\s*"POST"/);
});

test("State-specific CTAs and customer copy follow one shared membership read",()=>{
 assert.match(journey,/createContext<ReturnType<typeof useHelixAccess>\|null>/);
 assert.match(journey,/useContext\(HelixMembershipContext\)/);
 assert.match(journey,/if\(!access\) return null/);
 assert.match(journey,/phase==="member"/);
 assert.match(journey,/phase==="visitor" \|\| phase==="nonmember"/);
 assert.match(journey,/phase==="unavailable"/);
 assert.match(journey,/href="\/billing\?plan=HELIX"/);
 assert.ok(journey.includes('search={{view:"markets",mode:"live"}}'),
   "Public discovery should link to Markets while authenticated Exchange commands stay separate");
 assert.match(journey,/onAuthStateChange/);
 assert.match(journey,/controller.abort\(\)/);
});

test("Scoped restrained mobile experience protects usable controls",()=>{
 assert.match(css,/\[data-veto-helix-workspace\]/);
 assert.match(css,/\.vhx-member-steps/);
 assert.match(css,/@media\(max-width:800px\)/);
 assert.match(css,/@media\(max-width:620px\)/);
 assert.match(css,/focus-visible/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
});
