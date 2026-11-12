import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";

const root=readFileSync("src/routes/__root.tsx","utf8");
const review=readFileSync("review/charts/main.tsx","utf8");
const reviewHtml=readFileSync("review/charts/index.html","utf8");
const glass=readFileSync("src/components/charts/veto-charts-obsidian-glass.css","utf8");
const scope='html[data-veto-charts-glass="true"]';

test("same visual skin loads in both product build architectures",()=>{
  // SSR Charts site: never append the skin to the institutional app.
  assert.match(root,/import vetoChartsObsidianGlassCss from/);
  assert.match(root,/\.\.\.\(chartsProductSite \? \[\{ rel: "stylesheet", href: vetoChartsObsidianGlassCss \}\] : \[\]\)/);
  assert.match(root,/data-veto-charts-glass=\{chartsProductSite \? "true" : undefined\}/);
  // Static Charts Vite review: separate product entrypoint, not shared Intelligence.
  assert.match(review,/import "@\/components\/charts\/veto-charts-obsidian-glass.css";/);
  assert.match(reviewHtml,/<html lang="ru" data-veto-charts-glass="true">/);
});

test("responsive safety CSS remains the last stylesheet on SSR",()=>{
  const skin=root.indexOf('href: vetoChartsObsidianGlassCss');
  const responsive=root.indexOf('href: responsiveSafetyCss');
  assert.ok(skin>0 && responsive>skin,"responsive constraints must override the optional skin");
  assert.doesNotMatch(root.slice(responsive),/href: [a-zA-Z]+Css/);
});

test("all design surfaces require the Charts-only root marker",()=>{
  const surfaces=[
    ".v10-workspace",
    ".vc86-landing",
    ".vc73-auth",
    ".vel-shell",
    ".vcom-root",
    ".veto-academy-theme-page",
    ".vc-money",
  ];
  for(const surface of surfaces)assert.ok(glass.includes(scope+" "+surface),surface);
  // Unscoped main selectors would inadvertently affect charts inside Intelligence.
  assert.doesNotMatch(glass,/^\s*\.(?:v10-workspace|vc86-landing|vc73-auth|vel-shell|vcom-root|veto-academy-theme-page|vc-money)(?:[.[:#\s,{]|$)/m);
  assert.doesNotMatch(glass,/^\s*(?:body|html|:root)\s*\{/m);
});

test("Commerce pricing, founder and Academy v146 are covered without altering data",()=>{
  for(const surface of [
    ".vc-money .vc-money-plan-pro",
    ".vc-money .vc-money-table-wrap",
    ".vc-money .vc-money-nav",
    ".vc-founder",
    ".vc-access-current",
    ".vc-commerce-paper-milestone",
    ".academy-learning-desk",
    ".academy-practice",
    ".veto-academy-checkpoint",
  ])assert.ok(glass.includes(surface),"missing surface: "+surface);
  for(const protectedSelector of [
    ".academy-practice__option",
    ".academy-practice__feedback",
    ".vc-money-yes",
    ".vc-money-price",
  ])assert.ok(!glass.includes(protectedSelector),"data/state style may not be restyled: "+protectedSelector);
  assert.match(glass,/\.vc-money :is\(\.vc-money-cta-primary,\.vc-money-plan-button\):disabled/);
});

test("market and risk semantics never get cosmetic glass overrides",()=>{
  for(const token of [
    "--v19-plot:", "--v19-bull:", "--v19-bear:", "--v19-grid:",
    "--pos:", "--neg:", "--warn:",
  ])assert.ok(!glass.includes(token),token);
  for(const forbidden of [
    ".v17-price-canvas {", ".v10-canvas {", ".veto-world-eye__gpu-canvas {",
    ".v10-ohlcv {", ".veto-world-eye__canvas {",
  ])assert.ok(!glass.includes(forbidden),forbidden);
});

test("glass is optional and respects mobility, reduced motion and transparency",()=>{
  assert.match(glass,/@supports \(\(backdrop-filter: blur\(1px\)\)/);
  assert.match(glass,/@media \(min-width: 800px\)/);
  assert.match(glass,/@media \(max-width: 799px\), \(prefers-reduced-transparency: reduce\)/);
  assert.match(glass,/@media \(prefers-reduced-motion: reduce\)/);
  assert.match(glass,/-webkit-backdrop-filter: none;/);
  assert.match(glass,/backdrop-filter: none;/);
  assert.match(glass,/:focus-visible/);
});

test("core ink, muted ink and rose focus pass AA contrast on graphite",()=>{
  const getHex=(name)=>{
    const m=glass.match(new RegExp("--"+name+":\\s*(#[0-9a-f]{6})\\s*;","i"));
    assert.ok(m,"missing token "+name);
    return m[1];
  };
  const luminance=(hex)=>{
    const a=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
    const [r,g,b]=a.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  };
  const ratio=(x,y)=>{
    const [a,b]=[luminance(x),luminance(y)].sort((a,b)=>b-a);
    return (a+.05)/(b+.05);
  };
  const surface=getHex("vog-graphite");
  for(const label of ["vog-ink","vog-muted","vog-rose"]){
    const contrast=ratio(getHex(label),surface);
    assert.ok(contrast>=4.5,label+" contrast "+contrast.toFixed(2)+" is below WCAG AA");
  }
});

test("stylesheet remains syntactically balanced",()=>{
  const css=glass.replace(/\/\*[\s\S]*?\*\//g,"");
  let count=0;
  for(const char of css){
    if(char==="{")count++;
    if(char==="}")count--;
    assert.ok(count>=0,"unmatched closing brace");
  }
  assert.equal(count,0,"unclosed stylesheet block");
});

test("premium glass is only a presentation layer over the existing VETO terminal",()=>{
  const terminal=readFileSync("src/components/charts/veto-terminal-v18.tsx","utf8");
  const decision=readFileSync("src/components/charts/veto-charts-v125-decision-surface.tsx","utf8");
  const paper=readFileSync("src/components/charts/veto-charts-v129-paper-dock.tsx","utf8");
  const landing=readFileSync("src/components/charts/veto-charts-v86-landing.tsx","utf8");

  // Match actual DOM components, not a standalone design concept.
  assert.match(terminal,/className="v18-header"/);
  assert.match(terminal,/className="v18-tabs"/);
  assert.match(decision,/className="v125-decision-surface"/);
  assert.match(paper,/className="v129-paper-dock"/);
  assert.match(landing,/className="vc86-landing vc92-cinematic"/);
  assert.match(landing,/className="vc86-card"/);

  // The real app owns the overall theme, chart and state palette.
  assert.doesNotMatch(glass,/--v19-(?:bg|header|surface|panel|control|rail|hover|text|muted|subtle):/);
  assert.doesNotMatch(glass,/--vc106-(?:bg|surface|elevated|ruby)/);
  assert.doesNotMatch(glass,/--vc-bg:|--vcm-bg:|--vel-burgundy:/);
  assert.doesNotMatch(glass,/\.v10-workspace\[data-theme="dark"\]\s*\{[^}]*background:/);
  assert.doesNotMatch(glass,/\.vc86-landing\[data-v106-landing\]\s*\{[^}]*background:/);
  assert.doesNotMatch(glass,/\.(?:v10-panel|v10-canvas)\s*\{[^}]*background:/);

  const statePanelStart=glass.indexOf("/* Borders only: selected/disabled/risk state fills");
  const statePanelEnd=glass.indexOf("/*",statePanelStart+4);
  assert.ok(statePanelStart>0 && statePanelEnd>statePanelStart);
  assert.doesNotMatch(glass.slice(statePanelStart,statePanelEnd),/background:/);

  assert.match(glass,/\.v129-paper-dock\),/);
  assert.match(glass,/blur\(9px\)/);
  assert.match(glass,/@media \(max-width: 799px\), \(prefers-reduced-transparency: reduce\)/);
});
