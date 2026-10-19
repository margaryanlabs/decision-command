import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { wrapEditorialThought } from "../src/components/public/genesis-quote-art.ts";

const renderer=readFileSync(new URL("../src/components/public/genesis-quote-art.ts",import.meta.url),"utf8");
const card=readFileSync(new URL("../src/components/public/genesis-orb-insight-card.tsx",import.meta.url),"utf8");
const delivery=readFileSync(new URL("../src/components/public/genesis-story-delivery.ts",import.meta.url),"utf8");
const orb=readFileSync(new URL("../src/components/public/genesis-living-orb.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/public/genesis-orb-reveal.css",import.meta.url),"utf8");

const context={measureText:(v)=>({width:[...v].length*9})};

test("long mixed-language editorial thoughts wrap within card width",()=>{
  const lines=wrapEditorialThought(context,"Дисциплина в управлении рисками важнее чем доходность и красивый прогноз",140);
  assert.ok(lines.length>=3);
  assert.ok(lines.every(line=>context.measureText(line).width<=140));
  assert.equal(lines.join(" "),"Дисциплина в управлении рисками важнее чем доходность и красивый прогноз");
});
test("a very long unbroken token cannot overflow the artwork",()=>{
  const text="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const lines=wrapEditorialThought(context,text,60);
  assert.ok(lines.length>1);
  assert.ok(lines.every(line=>context.measureText(line).width<=60));
  assert.equal(lines.join(""),text);
});
test("the actual story export is local 9:16 PNG and properly disclosed",()=>{
  assert.match(renderer,/const WIDTH = 1080/);
  assert.match(renderer,/const HEIGHT = 1920/);
  assert.match(renderer,/canvas\.toBlob\(resolve,"image\/png"\)/);
  assert.match(renderer,/Not a verbatim quote/);
  assert.match(renderer,/EDITORIAL PARAPHRASE/);
  assert.match(renderer,/Не дословная цитата/);
  assert.doesNotMatch(renderer,/fetch\(|axios|supabase|randomUUID|localStorage/);
  assert.match(card,/exportGenesisQuoteCard\(mind,ru\?"ru":"en"\)/);
  assert.match(delivery,/URL\.createObjectURL\(blob\)/);
  assert.match(delivery,/anchor\.download=filename/);
  assert.match(card,/shareGenesisStoryImage\(freshArtwork,filename/);
  assert.match(card,/role="status" aria-live="polite"/);
  assert.match(css,/vg-mind-story-export/);
});
test("focused thinker dims ordinary lights, links only similarly categorized peers",()=>{
  assert.match(orb,/Focus constellation: related editorial/);
  assert.match(orb,/item\.category===focusedMind\.category/);
  assert.match(orb,/ctx\.quadraticCurveTo\(/);
  assert.match(orb,/activeRef\.current \? \.48 : 1/);
  assert.match(orb,/glow\(ctx,focusNode\.x,focusNode\.y,haloRadius,\.56\)/);
  assert.match(orb,/!activeRef\.current && !showPersonalRef\.current/);
});
