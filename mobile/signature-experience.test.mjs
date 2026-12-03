import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=name=>readFileSync(new URL("./src/"+name,import.meta.url),"utf8");
test("shared research visual rules cover all three workspaces",()=>{const css=src("signature-theme.css");assert.ok(css.includes(":is(.live-dialogue,.charts-workspace,.personal-workspace) .vai-research-grid"));assert.ok(css.includes(".vai-vol-track>span"));assert.ok(css.includes(".vai-level-row"))});
test("signature animations are state-bound and reduced-motion safe",()=>{const css=src("signature-theme.css");assert.ok(css.includes(".observer-pulse[data-observer-state=CHART_READY]::after"));assert.ok(css.includes(".signature-core[data-state=waiting]::before"));assert.ok(css.includes("prefers-reduced-motion:reduce"));assert.ok(css.includes(".pane-slot[hidden]"));assert.ok(src("signature-core.jsx").includes("no progress estimate"))});
test("evidence citation focuses a receipt rather than arbitrary page region",()=>{const s=src("live-dialogue.jsx");assert.ok(s.includes("data-evidence-number"));assert.ok(s.includes("target.focus({preventScroll:true})"));assert.ok(s.includes("tabIndex={-1}"))});

test("canonical palette and text colors meet contrast targets in both themes",()=>{
 const css=src("design-tokens.css");
 const read=(block)=>Object.fromEntries([...block.matchAll(/(--[\w-]+):([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
 const base=read(css.split(".app {")[1].split("}")[0]),light={...base,...read(css.split(".app.light {")[1].split("}")[0])};
 const resolve=(tokens,key)=>{const v=tokens[key],match=/^var\((--[\w-]+)\)$/.exec(v);return match?resolve(tokens,match[1]):v};
 const luminance=hex=>{assert.match(hex,/^#[0-9a-f]{6}$/i);const rgb=hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]};
 const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
 assert.equal(base["--obsidian"],"#0A0A0C");assert.equal(base["--burgundy"],"#681A2B");assert.equal(base["--platinum"],"#F5F5F6");
 for(const mode of [base,light]){
  for(const surface of ["--bg","--surface","--inset","--elevated"])for(const foreground of ["--fg","--muted"])assert.ok(contrast(resolve(mode,foreground),resolve(mode,surface))>=4.5,foreground+" on "+surface);
  assert.ok(contrast(resolve(mode,"--on-brand"),resolve(mode,"--brand"))>=4.5);
  assert.equal(mode["--touch-target"],"44px");
 }
});
test("Mobile loads canonical tokens first and does not redefine brand or surface values in legacy CSS",()=>{
 const entry=src("main.jsx"),legacy=src("styles.css");
 assert.ok(entry.indexOf('import "./design-tokens.css"')>=0&&entry.indexOf('import "./design-tokens.css"')<entry.indexOf('import "./styles.css"'));
 for(const key of ["bg","brand","fg","surface","muted","inset","on-brand"])assert.ok(!new RegExp("--"+key+":#","i").test(legacy));
 assert.ok(!/#(?:D997AA|B84A68)\b/i.test(src("design-tokens.css")+legacy+src("signature-theme.css")));
});

test("shared product heading is used by Markets, Activity, Personal and research rooms",()=>{
 for(const name of ["product-markets.jsx","activity-workspace.jsx","command-center.jsx","research-workspace.jsx"]){const code=src(name);assert.ok(code.includes('from "./mobile-product-heading.jsx"'));assert.ok(code.includes("<MobileProductHeading "))}
 assert.ok(src("mobile-product-heading.jsx").includes('data-mobile-product-heading="true"'));
 assert.ok(src("mobile-product-heading.jsx").includes("<h1>{title}</h1>"));
});

test("compact signature binds planning and completion to actual operations",()=>{
 const core=src("signature-core.jsx"),dialogue=src("live-dialogue.jsx"),plan=src("financial-plan-panel.jsx"),css=src("signature-theme.css");
 assert.ok(core.includes('data-signature-compact={compact?"true":undefined}'));
 assert.ok(core.includes('aria-atomic="true"'));
 assert.ok(dialogue.includes('<SignatureCore state={state} ru={ru} compact/>'));
 assert.ok(plan.includes('planning&&<SignatureCore state="planning" ru={ru} compact/>'));
 assert.ok(css.includes('.app .signature-core[data-state=planning]::after'));
 assert.ok(css.includes('.app[data-visible=false] .signature-core [data-mark-part]'));
});

test("evidence focus is cancellable and observer pulse requires foreground admission",()=>{
 const dialogue=src("live-dialogue.jsx"),css=src("signature-theme.css"),activity=src("activity-workspace.jsx");
 assert.ok(dialogue.includes("cancelAnimationFrame(focusFrame.current)"));
 assert.ok(dialogue.includes("closeEvidence(true)"));
 assert.ok(dialogue.includes("targetIndex===i"));
 assert.ok(activity.includes("observerPulseActive(observer,active)"));
 assert.ok(css.includes('.observer-pulse[data-pulse-active=true]::after'));
});
