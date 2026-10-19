import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {earthSolarVector} from "../src/components/world/veto-earth-imagery.ts";

const read = (path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("solar terminator follows UTC and seasonal geometry rather than fabricated real-time imagery",()=>{
  const equinox=earthSolarVector(new Date("2026-03-20T12:00:00Z"));
  assert.ok(Math.abs(equinox.longitude)<.01);
  assert.ok(Math.abs(equinox.latitude)<2);
  const summer=earthSolarVector(new Date("2026-06-21T12:00:00Z"));
  const winter=earthSolarVector(new Date("2026-12-21T12:00:00Z"));
  assert.ok(summer.latitude>22 && summer.latitude<24);
  assert.ok(winter.latitude< -22 && winter.latitude> -24);
  assert.ok(Math.abs(earthSolarVector(new Date("2026-03-20T00:00:00Z")).longitude-180)<.01);
});
test("satellite assets use exactly two pinned official NASA imagery endpoints",()=>{
  const vercel=JSON.parse(read("vercel.json"));
  const refs=vercel.rewrites.filter(x=>x.source.startsWith("/earth/"));
  assert.equal(refs.length,2);
  assert.deepEqual(refs.map(x=>x.source),["/earth/blue-marble.png","/earth/city-lights.png"]);
  assert.ok(refs.every(x=>x.destination.startsWith("https://svs.gsfc.nasa.gov/vis/")));
  assert.ok(refs.some(x=>x.destination.endsWith("bluemarble-2048.png")));
  assert.ok(refs.some(x=>x.destination.endsWith("earthatnight-2048.png")));
  const assets=read("src/components/world/veto-earth-imagery.ts");
  assert.match(assets,/blueMarble: "\/earth\/blue-marble\.png"/);
  assert.match(assets,/cityLights: "\/earth\/city-lights\.png"/);
  assert.match(assets,/Promise\.all/);
  assert.match(assets,/getImageData/);
  assert.match(assets,/finish\(null\)/);
  assert.doesNotMatch(assets,/api[-_]?key|secret|Math\.random\(/i);
});
test("satellite renderer retains genuine Earth cartography, live source pins, and offline fallback",()=>{
  const world=read("src/components/world/veto-world-eye.tsx");
  const shader=read("src/components/world/veto-earth-shader.ts");
  const css=read("src/components/world/veto-world-eye.css");
  assert.match(world,/loadEarthImagery\(\)\.then/);
  assert.match(world,/renderTexturedEarth\(ctx,cx,cy,radius,view,imagery,new Date\(\)\)/);
  assert.match(world,/drawSphere\(ctx,cx,cy,radius,view,landMask\(\)\)/);
  assert.match(world,/drawGrid\(ctx,cx,cy,radius,view\)/);
  assert.match(world,/project\(observation\.longitude,observation\.latitude,view,cx,cy,radius\)/);
  assert.match(world,/<WorldEventsDesk/);
  assert.match(world,/<WorldPolicyDesk/);
  assert.match(world,/OFFLINE TERRAIN · NATURAL EARTH/);
  assert.match(shader,/earthSolarVector\(now\)/);
  assert.match(shader,/blueMarble/);
  assert.match(shader,/cityLights/);
  assert.match(shader,/smooth\(-\.13,\.20,illumination\)/);
  assert.match(shader,/NASA Blue Marble \/ night-lights mosaics/);
  assert.match(css,/\.veto-world-eye__satellite-caption/);
  assert.match(css,/\.veto-world-eye__stage/);
  assert.match(css,/@media\(max-width:740px\)/);
  assert.doesNotMatch(shader,/executeTrade|sendOrder|setKillSwitch|fakeEvent/);
});
