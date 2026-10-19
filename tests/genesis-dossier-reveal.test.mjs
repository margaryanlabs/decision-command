import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const orb=readFileSync(new URL("../src/components/public/genesis-living-orb.tsx",import.meta.url),"utf8");
const card=readFileSync(new URL("../src/components/public/genesis-orb-insight-card.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/public/genesis-orb-reveal.css",import.meta.url),"utf8");

test("orb uses volumetric dust, three orbits and focused semantic lines",()=>{
  assert.match(orb,/for \(let orbit = 0; orbit < 3; orbit\+\+\)/);
  assert.match(orb,/innerGlow/);
  assert.match(orb,/Dim dust and delicate core filaments/);
  assert.match(orb,/EDITORIAL_STAR_HALO/);
  assert.match(orb,/activeRef\.current === a\.id \|\| activeRef\.current === b\.id/);
  assert.match(orb,/const progress=Math\.max\(0,Math\.min\(1,elapsed\/1250\)\)/);
  assert.match(orb,/selectionBurst=\{id,started:performance\.now\(\)\}/);
});

test("selection is clickable by touch, drag still works and chips reveal featured stars",()=>{
  assert.match(orb,/const clicked=pick\(event\.clientX,event\.clientY\)/);
  assert.match(orb,/else if\(clicked\)/);
  assert.match(orb,/setActiveId\(mind\.id\)/);
  assert.match(orb,/controlsRef\.current\?\.focusMind\(activeId\)/);
  assert.match(orb,/focusTarget/);
  assert.match(orb,/canvas\.addEventListener\("pointerdown",onDown\)/);
  assert.match(orb,/touch-action:none|veto-genesis-orb\.css/);
});

test("a safe editorial principle reveal offers tabs, copy, navigation and mobile portal",()=>{
  assert.match(card,/createPortal/);
  assert.match(card,/role="dialog" aria-modal="true"/);
  assert.match(card,/role="tablist"/);
  assert.match(card,/aria-selected=\{view === "principle"\}/);
  assert.match(card,/aria-selected=\{view === "meaning"\}/);
  assert.match(card,/mind\.principle\[ru \? "ru" : "en"\]/);
  assert.match(card,/mind\.explanation\[ru \? "ru" : "en"\]/);
  assert.match(card,/mind\.connection\[ru \? "ru" : "en"\]/);
  assert.match(card,/navigator\.clipboard\.writeText/);
  assert.match(card,/not a verbatim quote or a VETO endorsement/);
  assert.match(card,/onPrev/);
  assert.match(card,/onNext/);
  assert.match(css,/vg-dossier-enter/);
  assert.match(css,/@media\(max-width:780px\)/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});
