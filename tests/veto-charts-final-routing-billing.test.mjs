import {RENAISSANCE_WORKSPACES} from "../src/domain/veto-charts-workspaces.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import * as routes from "../src/domain/veto-charts-account-route.ts";
import * as sale from "../src/domain/veto-charts-billing-availability.ts";
import * as readout from "../src/domain/veto-charts-billing-readout.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("VETO account ten tabs are stable links; untrusted views are rejected",()=>{
 const views=["overview","bots","watch","profile","watchlist","cloud",
              "journal","exchange","quant","membership","portfolio","risk"];
 for(const tab of views){
  const path=routes.accountHref(tab);
  assert.equal(routes.readAccountTab(path.split("?")[1]??""),tab);
 }
 assert.equal(routes.readAccountTab("?view=unknown"),"overview");
 assert.equal(routes.readAccountTab("?view=bots&view=membership"),"overview");
 assert.equal(routes.readAccountRun("?view=bots&run=run_ABC-123"),"run_ABC-123");
 assert.equal(routes.readAccountRun("?view=bots&run=a&run=b"),null);
 assert.equal(routes.readAccountRun("?view=exchange&run=a"),null);
});

test("OTP returnTo never accepts foreign, unexpected, or ambiguous destinations",()=>{
 for(const unsafe of ["https://evil.example","//evil.example","/\\evil.example","/unknown",
  "/billing?plan=RESEARCH","/billing?plan=HELIX&cycle=annual",
  "/billing?plan=PRO&plan=HELIX","/billing?plan=PRO&cycle=monthly&cycle=annual"]){
  assert.equal(routes.safeAuthReturn("/login","?returnTo="+encodeURIComponent(unsafe)),"/account");
 }
 assert.equal(routes.safeAuthReturn("/login",
  "?returnTo="+encodeURIComponent("/account?view=bots&run=qa_run_123")),
  "/account?view=bots&run=qa_run_123");
 assert.equal(routes.safeAuthReturn("/register",
  "?returnTo="+encodeURIComponent("/billing?plan=PRO&cycle=annual")),
  "/billing?plan=PRO&cycle=annual");
 assert.equal(routes.safeAuthReturn("/login",
  "?returnTo="+encodeURIComponent("/billing?plan=HELIX&cycle=monthly")),
  "/billing?plan=HELIX&cycle=monthly");
 assert.equal(routes.safeAuthReturn("/account","?view=journal"),"/account?view=journal");
});

test("only known Paper strategies survive the post-auth destination",()=>{
 for(const strategy of routes.PAPER_STRATEGIES){
  const target=routes.accountHref("bots",null,"paper",strategy);
  assert.equal(routes.readAccountPaperStrategy(target.split("?")[1]),strategy);
  assert.equal(routes.safeAuthReturn("/login","?returnTo="+encodeURIComponent(target)),target);
 }
 for(const query of ["view=bots&strategy=HELIX","view=bots&strategy=MOMENTUM&strategy=BREAKOUT",
  "view=bots&strategy=MOMENTUM&mode=live","view=bots&strategy=MOMENTUM&run=a","view=exchange&strategy=MOMENTUM"])
  assert.equal(routes.readAccountPaperStrategy(query),null);
});

test("an exact invoice can survive login without allowing URL injection or annual HELIX",()=>{
 const order="vc_helix_monthly_11111111-1111-4111-8111-111111111111";
 const target="/billing?orderId="+order;
 const returnTo=path=>"?returnTo="+encodeURIComponent(path);
 assert.equal(routes.safeAuthReturn("/login",returnTo(target)),target);
 assert.equal(routes.safeAuthReturn("/login",returnTo(target+"&orderId="+order)),"/account");
 assert.equal(routes.safeAuthReturn("/login",returnTo(target.replace("monthly","annual"))),"/account");
 assert.equal(routes.safeAuthReturn("/login",returnTo(target+"&external=https://evil.example")),target);
 assert.equal(sale.readChartsInvoiceId("?orderId=https://evil.example"),null);
});

test("authenticated account UI handles history and preserves OTP intent",()=>{
 const src=read("src/components/charts/veto-charts-account.tsx");
 assert.match(src,/window\.history\.pushState/);
 assert.match(src,/window\.addEventListener\("popstate"/);
 assert.match(src,/window\.location\.assign\(destination\)/);
 assert.match(src,/safeAuthReturn\(window\.location\.pathname,window\.location\.search\)/);
 assert.doesNotMatch(src,/setTab\("overview"\);\s*setNotice\("Email подтверждён/);
});

test("premium HELIX renewal is never downgraded to PRO or sold on generic readiness",()=>{
 const dash=read("src/components/charts/veto-charts-billing-dashboard.tsx");
 const pricing=read("src/components/charts/veto-charts-membership.tsx");
 assert.match(dash,/verifiedChartsRenewalHref\(m\?\.tier,m\?\.cycle,availablePlans\)/);
 assert.match(dash,/renewalAvailable&&renewalHref/);
 assert.match(dash,/snapshot\.paymentsReady/);
 assert.doesNotMatch(dash,/m\?\.tier==="PLUS"\?"PLUS":"PRO"/);
 assert.match(dash,/Автоматических списаний нет/);
 assert.match(pricing,/availablePlans\.includes\(plan\.id/);
 assert.match(pricing,/returnTo=/);
 assert.match(pricing,/chartsCheckoutPlans\.join/);
 assert.match(pricing,/data-charts-commerce=\{chartsCheckoutReady\?/);
});

test("standard bot cards cannot impersonate four live strategies or overflow narrow phones",()=>{
 const component=read("src/components/charts/veto-helix-collection.tsx");
 const css=read("src/components/charts/veto-helix-collection.css");
 assert.match(component,/setSelectedStandardBot\(old=>old===b\.id\?null:b\.id\)/);
 assert.match(component,/selectedProtocol\?\<section/);
 assert.match(component,/aria-expanded=\{selectedStandardBot===b\.id\}/);
 assert.match(component,/t\.standardNote/);
 assert.doesNotMatch(component,/key=\{b\.id\} onClick=\{onPaper\}/);
 assert.match(css,/@media \(max-width:460px\)/);
 assert.match(css,/\.vhx-bot-grid\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(css,/\.vhx-selected-strategy/);
});


test("pricing uses the shared touch-safe platform navigation and one HELIX card",()=>{
 const pricing=read("src/components/charts/veto-charts-membership.tsx");
 const nav=read("src/components/charts/veto-charts-global-nav.tsx");
 const css=read("src/components/charts/veto-platform.css");
 assert.doesNotMatch(pricing,/vc-final-pricing-nav|vc-money-helix-separate/);
 assert.deepEqual(Object.values(RENAISSANCE_WORKSPACES),["/account","/veto-charts","/veto-ai","/eye-lite","/helix-private"]);
 for(const name of Object.keys(RENAISSANCE_WORKSPACES))
  assert.ok(nav.includes("[routes."+name+","),name+" is reachable");
 for(const frozen of ["/charts-bots","/community","/invest","/portfolio","/scalp"])
  assert.equal(nav.includes('"'+frozen+'"'),false,frozen+" stays out of navigation");
 assert.ok(nav.includes('"/pricing"'));
 assert.match(nav,/aria-current/);
 assert.match(css,/--vi-accent: #681a2b/);
 assert.match(css,/min-height: 44px/);
 assert.match(pricing,/availablePlans\.includes\(plan\.id/);
 assert.match(pricing,/canCheckout/);
});

test("Render slash-variant Account supports shareable tabs and safe OTP return without open redirects",()=>{
 const account=read("src/components/charts/veto-charts-account.tsx");
 for(const good of ["/account","/account/"])
  assert.equal(routes.isChartsAccountPath(good),true);
 for(const bad of ["/account//","/account/other","/account.evil","//account","/login"])
  assert.equal(routes.isChartsAccountPath(bad),false);
 assert.equal(routes.safeAuthReturn("/account/","?view=journal"),"/account?view=journal");
 assert.equal(routes.safeAuthReturn("/login",
  "?returnTo="+encodeURIComponent("/account/?view=bots&run=qa_run_123")),
  "/account?view=bots&run=qa_run_123");
 assert.equal(routes.safeAuthReturn("/login",
  "?returnTo="+encodeURIComponent("/account//?view=bots")),"/account");
 assert.match(account,/isChartsAccountPath\(window\.location\.pathname\)/);
 assert.match(account,/window\.history\.pushState\(window\.history\.state,"",href\)/);
 assert.match(account,/window\.addEventListener\("popstate",onPop\)/);
 assert.match(account,/setSelectedBotRunId\(readAccountRun\(window\.location\.search\)\)/);
 assert.match(account,/className="vi-member-select"/);
});

test("public merchant availability never enables unlisted SKUs or Research",()=>{
 const parse=sale.parseChartsCheckoutAvailability;
 assert.deepEqual(parse(null),[]);
 assert.deepEqual(parse({ready:false,plans:["PLUS","PRO"]}),[]);
 assert.deepEqual(parse({ready:true}),[]);
 assert.deepEqual(parse({ready:true,plans:"PLUS"}),[]);
 assert.deepEqual(parse({ready:true,plans:["RESEARCH","FREE",null,1]}),[]);
 assert.deepEqual(parse({ready:true,plans:["HELIX","PLUS","HELIX","NOT_A_PLAN","PRO"]}),["HELIX","PLUS","PRO"]);
 assert.deepEqual(sale.availableChartsStorefrontPlans(["HELIX"]),[]);
 assert.deepEqual(sale.availableChartsStorefrontPlans(["HELIX","PRO"]),["PRO"]);
 const pricing=read("src/components/charts/veto-charts-membership.tsx");
 assert.match(pricing,/parseChartsCheckoutAvailability\(r\)/);
 assert.match(pricing,/availableChartsStorefrontPlans\(availablePlans\)/);
 assert.match(pricing,/index===1&&chartsCheckoutReady/);
 assert.doesNotMatch(pricing,/Оплата Plus и Pro доступна через серверный NOWPayments/);
});
test("renewal links must preserve exact SKU, validated cycle, and server allowlist",()=>{
 const renew=sale.verifiedChartsRenewalHref;
 assert.equal(renew("PLUS","monthly",["PLUS"]),"/billing?plan=PLUS&cycle=monthly");
 assert.equal(renew("PRO","annual",["PRO"]),"/billing?plan=PRO&cycle=annual");
 assert.equal(renew("HELIX","monthly",["HELIX"]),"/billing?plan=HELIX&cycle=monthly");
 assert.equal(renew("HELIX","annual",["HELIX"]),null);
 assert.equal(renew("PRO","monthly",["PLUS"]),null);
 assert.equal(renew("RESEARCH","monthly",["PLUS","PRO"]),null);
 assert.equal(renew("PRO","legacy",["PRO"]),null);
 assert.equal(renew("PRO","monthly&plan=HELIX",["PRO"]),null);
 assert.equal(renew(null,"monthly",["PRO"]),null);
 const dash=read("src/components/charts/veto-charts-billing-dashboard.tsx");
 assert.match(dash,/const availablePlans=snapshot.checkoutPlans/);
 assert.match(read("src/domain/veto-charts-billing-readout.ts"),/parseChartsCheckoutAvailability\(\{ready:payload/);
 assert.match(dash,/verifiedChartsRenewalHref\(m\?\.tier,m\?\.cycle,availablePlans\)/);
 assert.match(dash,/snapshot\.paymentsReady&&\(!active\|\|renewalAvailable\)/);
});

test("Charts billing readout rejects malformed paid claims and tolerates corrupt history items",()=>{
 const verify=readout.readVerifiedChartsBillingSnapshot;
 const date="2026-11-17T12:00:00Z";
 const free={ok:true,ready:true,recurring:false,paymentsReady:false,tier:"FREE",
   active:false,membership:null,orders:[],notifications:[]};
 const paid={...free,tier:"PRO",active:true,paymentsReady:true,
  membership:{tier:"PRO",cycle:"annual",status:"active",
    activeFrom:date,activeUntil:"2027-11-17T12:00:00Z",cancelAtPeriodEnd:false}};
 const legacy={...paid,membership:{...paid.membership,cycle:"legacy",status:"legacy"}};
 // HELIX has independent membership identity but maps to effective PRO rights.
 const helix={...paid,membership:{...paid.membership,tier:"HELIX",cycle:"monthly"}};
 for(const accepted of [free,paid,legacy,helix])assert.ok(verify(accepted));
 assert.equal(verify(helix)?.membership?.tier,"HELIX","HELIX paid SKU must not display as PRO");
 for(const rejected of [
  null,{}, {...paid,recurring:true}, {...paid,orders:null},
  {...paid,notifications:undefined}, {...paid,membership:null},
  {...paid,active:false,membership:null}, {...free,tier:"PRO"},
  {...free,membership:paid.membership},
  {...paid,membership:{...paid.membership,tier:"HELIX"}},
  {...paid,tier:"RESEARCH"},
  {...paid,membership:{...paid.membership,cycle:"legacy",status:"active"}},
  {...paid,membership:{...paid.membership,activeUntil:"not-a-date"}},
 ] )assert.equal(verify(rejected),null);
 const malformed={...paid,orders:[null,{order_id:"x",plan_code:"PRO",billing_cycle:"annual",
  price_usd_cents:NaN,status:"finished",created_at:date,completed_at:date}]};
 assert.deepEqual(verify(malformed)?.orders,[]);
 const dashboard=read("src/components/charts/veto-charts-billing-dashboard.tsx");
 assert.match(dashboard,/readVerifiedChartsBillingSnapshot\(body\)/);
 assert.match(dashboard,/if\(raw\["ready"\]===false\)return \{ok:true,ready:false\} as const/);
 assert.match(dashboard,/MEMBERSHIP_READOUT_INVALID/);
 assert.match(read("src/domain/veto-charts-tier-access.ts"),/current\.plan_code==="HELIX"\?"PRO":current\.plan_code/);
 assert.match(read("src/domain/veto-charts-billing-readout.ts"),/m\['tier'\]==='HELIX'&&m\['cycle'\]!=='monthly'/);
 assert.match(dashboard,/event.kind==="payment_confirmed"\|\|event.kind==="payment_finished"/);
 assert.match(dashboard,/"VERIFIED":"EVENT"/);
});


test("Pricing cards stay compact and sale copy matches enabled SKUs",()=>{
 const pricing=read("src/components/charts/veto-charts-membership.tsx");
 const css=read("src/components/charts/veto-charts-membership-brand.css");
 assert.match(pricing,/const pricingDescription=chartsCheckoutReady/);
 assert.match(pricing,/chartsCheckoutPlans\.join\(", "\)/);
 assert.match(pricing,/Plans & pricing[\s\S]*?<p>\{pricingDescription\}<\/p>/);
 assert.match(pricing,/availablePlans\.includes\(plan\.id/);
 assert.match(pricing,/data-charts-commerce=\{chartsCheckoutReady\?/);
 assert.match(css,/P0 PRICING DENSITY/);
 assert.match(css,/\.vc-money \.vc-money-plan\{[\s\S]*?min-width:0;min-height:0/);
 assert.match(css,/\.vc-money \.vc-money-plan-button\{[\s\S]*?min-height:48px;font-size:13px/);
 assert.match(css,/margin:0 calc\(0px - var\(--vc-price-pad\)\) 12px/);
 assert.match(css,/\.vc-money \.vc-money-plan li\{font-size:13px/);
 assert.match(css,/@media\(max-width:620px\)\{[\s\S]*?\.vc-money \.vc-money-grid\{grid-template-columns:minmax\(0,1fr\)/);
 assert.match(css,/--vcm-accent:#681A2B/);
 assert.doesNotMatch(css,/\.vc-money \.vc-money-plan\s*\{[^}]*display:none/);
});

test("HELIX uses the same owner-scoped Exchange Hub as Account",()=>{
 const helix=read("src/components/charts/veto-execution-workspace.tsx");
 const account=read("src/components/charts/veto-charts-account.tsx");
 const route=read("src/routes/helix-private.tsx");
 const shared=read("src/components/charts/veto-charts-live-trading-lab.tsx");
 assert.match(helix,/import\("\.\/veto-charts-live-trading-lab"\)/);
 assert.match(helix,/<SharedExchangeHub ru=\{ru\}/);
 assert.match(helix,/data-veto-shared-exchange-hub="helix"/);
 assert.match(account,/VetoChartsLiveTradingLab key=\{member\.user\.id\}/);
 assert.match(route,/view === "exchanges" && <VetoHelixVenues ru=\{ru\}\/>/);
 assert.match(route,/activeOptions=\{\{ exact: true \}\} aria-current=\{id === activeSection \? "page" : undefined\}/);
 assert.match(shared,/\/api\/charts-live/);
 assert.match(shared,/VETO \/ EXCHANGE HUB/);
 assert.match(shared,/Supported exchanges\. One command center\./);
 assert.doesNotMatch(helix,/HELIX connection awaits verification|No Live connection|Подключение HELIX ожидает проверки/);
});

test("Risk Lab hero does not render literal JSX escape sequences",()=>{
 const risk=read("src/routes/risk-check.tsx");
 assert.equal(risk.includes(String.raw`</p>\n        <a`),false);
 assert.equal(risk.includes(String.raw`VETO\'s existing`),false);
 assert.match(risk,/href="#decision-desk"/);
});
