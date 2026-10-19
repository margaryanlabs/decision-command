import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const route=readFileSync(new URL("../src/routes/genesis.tsx",import.meta.url),"utf8");
const orb=readFileSync(new URL("../src/components/public/genesis-living-orb.tsx",import.meta.url),"utf8");
const match=readFileSync(new URL("../src/components/public/genesis-your-star.ts",import.meta.url),"utf8");
const insight=readFileSync(new URL("../src/components/public/genesis-personal-insight.tsx",import.meta.url),"utf8");
const video=readFileSync(new URL("../src/components/public/genesis-motion-card.tsx",import.meta.url),"utf8");

test("Your Star is derived from confirmed local card, never a fabricated founder record",()=>{
  assert.match(route,/<GenesisLivingOrb ru=\{ru\} personalStar=\{card\}/);
  assert.match(route,/\{card&&<div id="genesis-motion"/);
  assert.match(orb,/personalRef\.current/);
  assert.match(orb,/setShowPersonal\(true\)/);
  assert.match(orb,/id:"your-star"/);\n  assert.match(orb,/resolveOrbTap\\(/);
  assert.match(orb,/not real participants/);
  assert.match(match,/NOT AI analysis or an attribution of a quotation/);
  assert.match(match,/GenesisPersonalStar/);
  assert.doesNotMatch(match,/supabase|fetch\(|localStorage|sessionStorage|payment|uuid/i);
});

test("Personal insight is keyboard-accessible and does not overclaim historical endorsement",()=>{
  assert.match(insight,/role="dialog" aria-modal="true"/);
  assert.match(insight,/event\.key==="Escape"/);
  assert.match(insight,/event\.key==="Tab"/);
  assert.match(insight,/simple on-device theme match/);
  assert.match(insight,/no paid or registered star/);
  assert.match(insight,/href="#genesis-motion"/);
});

test("Vertical card provides real local 9:16 canvas export without payment/upload",()=>{
  assert.match(video,/const WIDTH = 540/);
  assert.match(video,/const HEIGHT = 960/);
  assert.match(video,/canvas\.captureStream/);
  assert.match(video,/new MediaRecorder\(stream/);
  assert.match(video,/MediaRecorder\.isTypeSupported/);
  assert.match(video,/video\/mp4/);
  assert.match(video,/video\/webm/);
  assert.match(video,/canvas\.toBlob/);
  assert.match(video,/URL\.createObjectURL/);
  assert.match(video,/Not a paid or reserved Genesis star|not a paid or reserved Genesis star/);
  assert.doesNotMatch(video,/supabase|fetch\(|\baxios\b|storage\.from/i);
  assert.match(video,/prefers-reduced-motion: reduce/);
});
