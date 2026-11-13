import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {eyeGeometry} from "../src/components/world/veto-earth-layout.ts";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("mobile orbit never clips the right edge, even at maximum zoom",()=>{
  for(const w of [280,320,360,375,393,430,480,600]){
    const geometry=eyeGeometry({width:w,height:415},1.23);
    assert.ok(geometry.cx+geometry.radius<=w-14,"right clipping at "+w+"px");
    assert.ok(geometry.cx-geometry.radius>=14,"left clipping at "+w+"px");
    assert.ok(geometry.cy+geometry.radius<=415-14,"bottom clipping at "+w+"px");
    assert.ok(geometry.cy-geometry.radius>=14,"top clipping at "+w+"px");
  }
});

test("GPU renderer has source-driven textures, real spherical geometry and fallback",()=>{
  const gpu=read("src/components/world/veto-earth-webgl.ts");
  const scene=read("src/components/world/veto-world-eye.tsx");
  assert.match(gpu,/getContext\("webgl2"/);
  assert.match(gpu,/texture\(u_day,geo\)/);
  assert.match(gpu,/sqrt\(max\(0\.0,1\.0-r\*r\)\)/);
  assert.match(gpu,/u_hasDay/);
  assert.match(gpu,/gl!\.drawArrays\(gl!\.TRIANGLES,0,3\)/);
  assert.match(gpu,/space\+=vec3\(\.34,\.54,\.68\)\*star/);
  assert.doesNotMatch(gpu,/fetch\(|Math\.random\(|mockEvent|createOrder|sendOrder/);
  assert.match(scene,/createEyeWebGlobe\(element,imagery,landMask\(\),liteMode\)/);
  assert.match(scene,/if\(!webglActive\)/);
  assert.match(scene,/drawSphere\(ctx,cx,cy,radius,view,landMask\(\),obsidian\)/);
  assert.match(scene,/glCanvas=useRef/);
  assert.match(scene,/className="veto-world-eye__gpu-canvas"/);
  assert.match(scene,/<WorldEventsDesk/);
  assert.match(scene,/<WorldPolicyDesk/);
});

test("pointer inertia and auto-rotate are frame-driven without a React state render per frame",()=>{
  const scene=read("src/components/world/veto-world-eye.tsx");
  assert.match(scene,/pendingPaint=useRef<number\|null>/);
  assert.match(scene,/currentPainter\.current\(\)/);
  assert.match(scene,/const startInertia=/);
  assert.match(scene,/Math\.exp\(-dt\/245\)/);
  assert.match(scene,/Math\.hypot\(lonSpeed,latSpeed\)<\.003/);
  assert.match(scene,/window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)/);
  assert.match(scene,/frame\.current\.lon=normLon\(frame\.current\.lon\+\.0047\*dt\)/);
  assert.match(scene,/paint\(\)/);
  assert.doesNotMatch(scene,/setRedraw\(/);
});

test("all positions share mobile-safe geometry and the UI retains verified depth",()=>{
  const scene=read("src/components/world/veto-world-eye.tsx");
  const css=read("src/components/world/veto-world-eye.css");
  assert.match(scene,/const \{cx,cy,radius\}=eyeGeometry\(size,view\.zoom\)/);
  assert.match(scene,/const \{cx,cy,radius\}=eyeGeometry\(size,frame\.current\.zoom\)/);
  assert.match(scene,/const height=liteMode\?.*window\.innerWidth<=740\|\|width<610\?415:640/);
  assert.match(scene,/className="veto-world-eye__source-depth"/);
  assert.match(scene,/events\.length/);
  assert.match(scene,/policyDocs\.length/);
  assert.match(scene,/Location alone is never a trading signal/);
  assert.match(css,/\.veto-world-eye__gpu-canvas/);
  assert.match(css,/height:640px;min-height:640px;max-height:640px/);
  assert.match(css,/height:415px;min-height:415px;max-height:415px/);
  assert.match(css,/env\(safe-area-inset-right\)/);
  assert.match(css,/overflow-y:auto/);
});
