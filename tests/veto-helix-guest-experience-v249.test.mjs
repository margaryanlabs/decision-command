import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
const route=read("src/routes/helix-private.tsx");
const membership=read("src/components/charts/veto-helix-member-journey-v241.tsx");
const guest=read("src/components/charts/veto-helix-guest-showcase-v249.tsx");
const css=read("src/components/charts/veto-helix-guest-showcase-v249.css");
const decision=read("src/components/charts/veto-helix-guest-decision-v250.tsx");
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
test("Guest V3 tells a coherent hypothetical decision story without fake market or execution states",()=>{
 for(const id of ["observe","research","challenge","decide","control","remember"])
  assert.ok(guest.includes('id:"'+id+'"'),"Missing stage "+id);
 assert.ok(guest.includes("aria-pressed={i===stage}"));
 assert.ok(guest.includes("onClick={()=>setStage(i)}"));
 assert.ok(guest.includes('id="vh249-process"'));
 assert.ok(guest.includes("HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd"));
 assert.ok(guest.includes('href="/billing?plan=HELIX"'));
 assert.ok(guest.includes('view:"explore",mode:"live"'));
 assert.ok(guest.includes('view:"markets",mode:"live"'));
 assert.ok(guest.includes("HelixDecisionGraphic stage={current.id} ru={ru}"));
 assert.ok(decision.includes("Product workflow illustration · not a live trading signal."));
 assert.ok(decision.includes('data-helix-visual-story={stage}'));
 assert.ok(decision.includes('key={stage}'));
 assert.ok(guest.includes('role="group" aria-label={ru?"Слои системы HELIX":"HELIX system layers"}'));
 assert.ok(guest.includes('onClick={()=>setLayerStep(i)}'));
 for(const visual of ['stage==="observe"','stage==="research"','stage==="challenge"','stage==="decide"','stage==="control"','stage==="remember"','stage==="execute"'])
  assert.ok(decision.includes(visual),"Missing distinct visual "+visual);
 for(const label of ["LONG","SHORT","WAIT","Risk Mandate","EXCHANGE"])
  assert.ok(decision.includes(label),"Decision visual missing grounded label "+label);
 assert.ok(!guest.includes("vh249-line-visual"),"Old decorative wave still present");
 assert.doesNotMatch(css,/vh249-orbit 65s linear infinite|vh249-soft 6s/);
 assert.doesNotMatch(guest,/fetch\(|localStorage|placeOrder|submitOrder|executeOrder|Math\.random|fakeProfit/);
 assert.doesNotMatch(decision,/fetch\(|localStorage|placeOrder|submitOrder|executeOrder|Math\.random|fakeProfit/);
 assert.doesNotMatch(guest,/674,802,060|4,380|guaranteed returns/i);
});
test("V249 is isolated, accessible, mobile responsive and respects motion preferences",()=>{
 assert.ok(guest.includes("aria-labelledby"));
 assert.ok(guest.includes("aria-pressed"));
 assert.ok(guest.includes("aria-live"));
 assert.ok(guest.includes("role=\"group\""));
 assert.ok(guest.includes("VetoHelixMeshArt"));
 assert.ok(guest.includes("VetoHelixLayerArt"));
 assert.ok(guest.includes("vh250-layer-index"));
 assert.ok(guest.includes("vh250-hero-flow"));
 assert.ok(css.includes("vh250-scene"));
 assert.ok(css.includes("prefers-reduced-motion:no-preference"));
 assert.ok(css.includes("vh250-draw"));
 assert.ok(css.includes("vh249-hero-visual .vh248-orbit-motion"));
 assert.ok(guest.includes('data-helix-hero-signal="market-decision-risk"'));
 for(const className of ["vh251-flow-market","vh251-flow-link-first","vh251-flow-decision","vh251-flow-link-second","vh251-flow-risk"])
  assert.ok(guest.includes(className),"Missing hero signal segment "+className);
 for(const motionName of ["vh251-reveal","vh251-node-emphasis","vh251-signal-pass","vh251-sphere-idle","vh251-mesh-idle"])
  assert.ok(css.includes(motionName),"Missing V251 motion "+motionName);
 assert.ok(css.includes("animation:vh251-sphere-idle 11s 2.8s ease-in-out infinite"));
 assert.ok(css.includes("vh251-signal-pass .68s 1.99s ease-in-out 1 both"));
 assert.ok(css.includes("vh251-signal-pass .68s 2.77s ease-in-out 1 both"));
 assert.ok(css.includes("animation:none!important;transform:none!important;will-change:auto"));
 assert.ok(css.includes("animation:none;transform:none;"));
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

test("Guest V3 product and research presentation stays honest and separate from member operations",()=>{
 const details=read("src/components/charts/veto-helix-guest-v3-details.tsx");
 assert.ok(guest.includes("data-helix-guest-v3"));
 assert.ok(guest.includes("data-helix-demo-case"));
 assert.ok(guest.includes("data-helix-demo-result"));
 assert.ok(guest.includes("Illustrative case · no market data"));
 assert.ok(guest.includes('result:"WAIT"'));
 assert.ok(guest.includes('result:"NO NEW POSITION"'));
 assert.ok(guest.includes("Research-stage product · trading edge not yet established"));
 assert.ok(guest.includes("<HelixGuestV3Details ru={ru}/>"));
 assert.ok(details.includes('stage="execute"'));
 assert.ok(details.includes("data-helix-target-architecture"));
 assert.ok(details.includes("data-helix-guest-tools"));
 assert.ok(details.includes("Verified trading edge is not claimed"));
 assert.ok(details.includes("Acceptance pending"));
 assert.ok(details.includes('view:"explore",mode:"live"'));
 assert.doesNotMatch(details,/fetch\(|localStorage|placeOrder|submitOrder|executeOrder|Math\.random/);
 assert.ok(css.includes("repeat(6,minmax(0,1fr))"));
 assert.ok(css.includes("repeat(3,minmax(0,1fr))"));
});

test("Guest V3 editorial navigation and accessible responsive polish",()=>{
 const details=read("src/components/charts/veto-helix-guest-v3-details.tsx");
 for(const [id,source] of [["vh249-process",guest],["vh3-adaptive",details],["vh3-tools",details],["vh3-research",details],["vh249-access",guest]]) {
  assert.ok(guest.includes('"#'+id+'"'),"Missing section shortcut "+id);
  assert.ok(source.includes('id="'+id+'"'),"Missing section target "+id);
 }
 assert.ok(guest.includes("data-helix-guest-navigation"));
 assert.ok(guest.includes('aria-atomic="true"'));
 assert.ok(guest.includes('disabled={stage===0}'));
 assert.ok(guest.includes("08 / PRIVATE ACCESS"));
 assert.ok(details.includes("No branch represents a trading signal."));
 assert.ok(css.includes('html[data-veto-appearance="light"] [data-veto-helix-workspace] .vh249[data-helix-guest-v3]'));
 assert.ok(css.includes(".vh3-section-nav a:focus-visible"));
 assert.ok(css.includes(".vh3-module-example summary"));
 assert.ok(css.includes("@media(max-width:360px)"));
});
