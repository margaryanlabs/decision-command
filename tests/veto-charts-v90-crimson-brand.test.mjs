import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const layers=[
 "src/components/charts/veto-charts-v86-landing.css",
 "src/components/charts/veto-charts-v87-motion-chart.css",
 "src/components/charts/veto-charts-v88-brand.css",
 "src/components/charts/veto-charts-v89-hero-scene.css",
];
const warm=/#dca886|#edc09c|#c38d72|#f0d6c3|#bc927c|#efbc8d|#c6a089|#76513e|#302720/ig;

test("V90: no orange, yellow, gold or copper in any legacy landing stylesheet",()=>{
 for(const path of layers){
   const css=read(path);
   assert.doesNotMatch(css,warm,`Found deprecated copper color in ${path}`);
   assert.match(css,/#ff553d/i,`No real red theme in ${path}`);
 }
});

test("V90: the actual logo assets are red, not the previous orange emblem",()=>{
 const publicMark=read("public/veto-mark.svg");
 const chartsMark=read("review/charts/public/veto-mark.svg");
 assert.equal(publicMark,chartsMark);
 assert.match(publicMark,/fill="#ff553d"/);
 assert.doesNotMatch(publicMark,/#f4bc77|#ffcc44/i);
 assert.match(publicMark,/fill="#f5f6f8"/);
});

test("V90: hero remains on the supported legacy route while replay chrome adopts burgundy",()=>{
 const main=read("src/components/charts/veto-charts-v88-brand.css");
 const chart=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
 const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
 assert.match(main,/--vc88-accent:#ff553d/);
 assert.match(main,/--vc88-focus:#ff6a55/);
 assert.match(main,/\.vc86-head-cta/);
 assert.match(main,/\.vc86-cta-primary/);
 assert.match(main,/\.vc87-controller/);
 assert.match(main,/\.vc87-periods button\[aria-pressed="true"\]/);
 assert.match(chart,/const shade=bull\?"#3acb9e":"#ff553d"/);
 // Down candles are semantically red; decorative replay cursor is Burgundy.
 assert.match(chart,/stroke="#A36A7B"/);
 assert.doesNotMatch(chart,/stroke="#ff553d"/);
 assert.match(chart,/v89ConfirmedDemoPivots/);
 assert.match(chart,/data-v89-scrubber="true"/);
 assert.match(landing,/const account = signedIn \? "\/account" : existingUserOnly \? "\/login" : "\/register"/,
    "landing registration remains gated in existing-user-only QA mode");
 assert.match(landing,/href=\{local\("\/veto-charts"\)\}/);
 assert.match(landing,/<VetoGenesisHero ru=\{ru\} account=\{ru \? account \+ "\?lang=ru" : account\}/);
});

test("V90: responsive red brand does not change the real trading terminal or signup logic",()=>{
 const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
 const main=read("src/components/charts/veto-charts-v88-brand.css");
 const chart=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
 assert.match(main,/@media\(max-width:550px\)/);
 assert.match(main,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(chart,/prefers-reduced-motion: reduce/);
 assert.match(chart,/IntersectionObserver/);
 assert.match(chart,/нe котировки|не котировки и не торговый сигнал/i);
 const account=read("src/components/charts/veto-charts-account.tsx");
 const copy=read("src/lib/veto-account-auth-copy.ts");
 const explorer=read("src/components/charts/veto-landing-chart-explorer.tsx");
 assert.match(account,/const auth=ACCOUNT_AUTH_COPY\[locale\]/);
 assert.match(copy,/otpDesc: "Вход по одноразовой ссылке или коду"/);
 assert.match(account,/shouldCreateUser:!existingUserOnly&&mode==="register"/);
 assert.match(landing,/<VetoLandingChartExplorer ru=\{ru\}\/>/);
 assert.match(explorer,/<VetoV87MotionChart ru=\{ru\} snapshot=\{LANDING_BTC_ARCHIVE\}/);
 assert.doesNotMatch(main,/(?:^|\n)\s*\.vc73-auth\s*\{/);
 assert.doesNotMatch(main,/(?:^|\n)\s*\.v10-workspace\s*\{/);
});


test("V90 Genesis hero account route preserves locale and existing-user-only restrictions",()=>{
 const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
 const account=landing.match(/const account = ([^;\n]+);/)?.[1];
 const href=landing.match(/<VetoGenesisHero ru=\{ru\} account=\{([^}]+)\}/)?.[1];
 assert.ok(account&&href);
 const choose=new Function("signedIn","existingUserOnly","return "+account);
 const localize=new Function("ru","account","return "+href);
 for(const signedIn of [false,true])for(const existing of [false,true])for(const ru of [false,true]){
   const expected=signedIn?"/account":existing?"/login":"/register";
   assert.equal(choose(signedIn,existing),expected);
   assert.equal(localize(ru,choose(signedIn,existing)),expected+(ru?"?lang=ru":""));
 }
});
