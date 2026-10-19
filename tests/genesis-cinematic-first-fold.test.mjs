import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const route=readFileSync(new URL("../src/routes/genesis.tsx",import.meta.url),"utf8");
const ceremony=readFileSync(new URL("../src/components/public/genesis-star-ceremony.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/genesis-cinematic-hero.css",import.meta.url),"utf8");
const orb=readFileSync(new URL("../src/components/public/genesis-living-orb.tsx",import.meta.url),"utf8");

test("Cinematic first fold retains a functional star creation CTA and globe discovery",()=>{
  assert.match(route,/href="#genesis-create" className="vg-button vg-button-primary"/);
  assert.match(route,/href="#genesis-minds" className="vg-button vg-button-ghost"/);
  assert.match(orb,/id="genesis-minds"/);
  assert.match(route,/Some ideas/);
  assert.match(route,/outlive markets/);
  assert.match(route,/Некоторые идеи/);
  assert.match(route,/переживают рынки/);
  assert.match(css,/\.vg-page \.vg-hero\{/);
  assert.match(css,/\.vg-page \.vg-hero \.vg-hero-orb/);
  assert.match(css,/@media\(max-width:780px\)/);
  assert.match(css,/@media\(max-width:430px\)/);
});

test("Star ceremony is triggered on actual local creation and never claims registration",()=>{
  assert.match(route,/setCeremonySequence\(prev => prev \+ 1\)/);
  assert.match(route,/setCeremonyOpen\(true\)/);
  assert.match(route,/ceremonyOpen && <GenesisStarCeremony/);
  assert.match(route,/setCard\(\{ category, message: message\.trim\(\)/);
  assert.match(ceremony,/PRIVATE PREVIEW|личный предпросмотр|private preview/i);
  assert.match(ceremony,/not a registered place/);
  assert.match(ceremony,/onClose/);
  assert.match(ceremony,/Пропустить|Skip/);
  assert.match(ceremony,/window\.clearTimeout/);
  assert.match(ceremony,/window\.setTimeout/);
  assert.doesNotMatch(ceremony,/supabase|fetch\(|payment|checkout/i);
});

test("Visual motion reduces when requested and avoids suppressing content access",()=>{
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(css,/animation:none!important/);
  assert.match(ceremony,/role="status" aria-live="polite"/);
  assert.match(ceremony,/href="#genesis-motion"/);
  assert.match(route,/prefers-reduced-motion: reduce/);
});
