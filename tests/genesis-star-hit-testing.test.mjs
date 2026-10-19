import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolveOrbTap } from "../src/components/public/genesis-orb-hit-testing.ts";

const orb = readFileSync(new URL("../src/components/public/genesis-living-orb.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/components/public/veto-genesis-orb.css", import.meta.url), "utf8");

function scene(extra={}){
 return {
   x:100,y:100,cx:100,cy:100,radius:80,
   personal:null,
   featured:[{id:"buffett",x:120,y:100,z:.85},{id:"marks",x:62,y:90,z:.72}],
   decorative:[{id:"buffett",x:100,y:110,z:.9},{id:"marks",x:72,y:120,z:.75}],
   coarsePointer:true,
   ...extra,
 };
}

test("priority: a personal point opens the user's private star", () => {
 assert.equal(resolveOrbTap(scene({personal:{id:"your-star",x:101,y:104,z:.98}})), "your-star");
});
test("a named star is forgiving to finger taps", () => {
 assert.equal(resolveOrbTap(scene({x:148,y:100})), "buffett");
});
test("a decorative point, not only a special node, opens a genuine curated thought", () => {
 assert.equal(resolveOrbTap(scene({x:100,y:110,featured:[]})), "buffett");
});
test("a finger tap on lit globe body still opens a thought when stars shift", () => {
 assert.equal(resolveOrbTap(scene({x:102,y:83,decorative:[]})), "buffett");
});
test("nearby empty space outside the sphere stays inert", () => {
 assert.equal(resolveOrbTap(scene({x:255,y:201})), null);
});
test("a star on the back side cannot be selected until it comes into view", () => {
 assert.equal(resolveOrbTap(scene({x:190,y:190,featured:[{id:"soros",x:190,y:190,z:-.8}],decorative:[],cx:0,cy:0,radius:50})),null);
});
test("hero scaling does not corrupt pointer coordinates; every light is mapped", () => {
 assert.match(orb,/const x = \(clientX - rect.left\) \* \(width \/ Math.max\(1,rect.width\)\)/);
 assert.match(orb,/const y = \(clientY - rect.top\) \* \(height \/ Math.max\(1,rect.height\)\)/);
 assert.match(orb,/screenDots = dots.map/);
 assert.match(orb,/EDITORIAL_ASSOCIATIONS\[filterRef.current\]/);
 assert.match(orb,/resolveOrbTap\(/);
 assert.match(orb,/setActiveId\(clicked\)/);
 assert.match(orb,/MousePointerClick/);
 assert.match(css,/vg-orb-tap-guide button/);
});
