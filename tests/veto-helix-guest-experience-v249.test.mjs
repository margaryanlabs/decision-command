import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
const route=read("src/routes/helix-private.tsx");
const membership=read("src/components/charts/veto-helix-member-journey-v241.tsx");
const guest=read("src/components/charts/veto-helix-guest-showcase-v249.tsx");
const css=read("src/components/charts/veto-helix-guest-showcase-v249.css");
const pkg=JSON.parse(read("package.json"));

test("V249 guest experience is restricted to verified visitor/nonmember presentation states",()=>{
 assert.match(route,/HelixGuestPresentationGate ru=\{ru\} enabled=\{live && view === "overview"\}/);
 assert.ok(membership.includes('access.phase==="visitor" || access.phase==="nonmember"'));
 assert.ok(membership.includes('return <HelixGuestShowcase ru={ru} signedIn={access.phase==="nonmember"}/>'));
 assert.ok(membership.includes('access.phase==="checking"'));
 assert.ok(membership.includes("if (!enabled || !access) return <>{children}</>"));
 assert.ok(route.includes("<HelixMembershipProvider>"));
 assert.ok(route.includes("<VetoLiveWorkspace ru={ru} helix positionsOnly={view === \"positions\"}/>"));
 assert.ok(route.includes('view === "risk" && (live ? <VetoLiveBotControls ru={ru} helix focusRisk/> : <RiskMandate ru={ru}/>)}'));
 assert.ok(route.includes('view === "explore" ? <HelixDiscover ru={ru}/>'));
});
test("V249 tells the verified product story without fake market or execution states",()=>{
 for(const id of ["observe","research","challenge","control","execute"])
  assert.ok(guest.includes('id:"'+id+'"'),"Missing stage "+id);
 assert.ok(guest.includes("aria-pressed={i===stage}"));
 assert.ok(guest.includes("onClick={()=>setStage(i)}"));
 assert.ok(guest.includes('id="vh249-process"'));
 assert.ok(guest.includes("HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd"));
 assert.ok(guest.includes('href="/billing?plan=HELIX"'));
 assert.ok(guest.includes('view:"explore",mode:"live"'));
 assert.ok(guest.includes('view:"markets",mode:"live"'));
 assert.ok(guest.includes("Illustrative logic; not a live signal"));
 assert.doesNotMatch(guest,/fetch\(|localStorage|placeOrder|submitOrder|executeOrder|Math\.random|fakeProfit/);
 assert.doesNotMatch(guest,/674,802,060|4,380|guaranteed returns/i);
});
test("V249 is isolated, accessible, mobile responsive and respects motion preferences",()=>{
 assert.ok(guest.includes("aria-labelledby"));
 assert.ok(guest.includes("aria-pressed"));
 assert.ok(guest.includes("aria-live"));
 assert.ok(guest.includes("role=\"group\""));
 assert.ok(guest.includes("VetoHelixMeshArt"));
 assert.ok(guest.includes("VetoHelixLayerArt"));
 for(const selector of [".vh249-hero",".vh249-theatre",".vh249-access",".vh249-offer","focus-visible"])
   assert.ok(css.includes(selector),selector);
 for(const width of ["1024px","700px","390px"])
   assert.ok(css.includes(width),width);
 assert.ok(css.includes("prefers-reduced-motion:reduce"));
 assert.ok(css.includes("[data-veto-helix-workspace] .vh249"));
 assert.equal((css.match(/\{/g)||[]).length,(css.match(/\}/g)||[]).length);
 assert.doesNotMatch(css,/#(?:ff69b4|a855f7|8b5cf6|ec4899|f472b6|db2777)/i);
 assert.ok(pkg.scripts["test:helix"].includes("veto-helix-guest-experience-v249.test.mjs"));
});
