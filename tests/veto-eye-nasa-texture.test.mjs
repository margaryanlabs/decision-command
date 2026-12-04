import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("NASA globe textures are same-origin on Render and pinned to exactly two official SVS assets",()=>{
  const route=read("src/routes/earth.$filename.tsx");
  const imagery=read("src/components/world/veto-earth-imagery.ts");
  assert.match(route,/createFileRoute\("\/earth\/\$filename"\)/);
  const urls=[...route.matchAll(/https:\/\/svs\.gsfc\.nasa\.gov\/vis\/[a-z0-9/-]+\.png/g)]
    .map(m=>m[0]);
  assert.deepEqual(urls,[
    "https://svs.gsfc.nasa.gov/vis/a000000/a002900/a002915/bluemarble-2048.png",
    "https://svs.gsfc.nasa.gov/vis/a000000/a002900/a002916/earthatnight-2048.png"
  ]);
  assert.match(imagery,/blueMarble: "\/earth\/blue-marble\.png"/);
  assert.match(imagery,/cityLights: "\/earth\/city-lights\.png"/);
  assert.match(route,/isAllowed\(filename\)/);
  assert.match(route,/status:404/);
  assert.match(route,/NASA_TEXTURE_UNAVAILABLE/);
  assert.match(route,/isExpectedImage\(bytes\)/);
  assert.match(route,/PNG_WIDTH=2048,PNG_HEIGHT=1024/);
  assert.match(route,/fromBuiltPublicAsset/);
  assert.match(route,/\.output","public","earth"/);
  assert.match(route,/stale-while-revalidate/);
  assert.match(route,/Same-origin delivery/);
});

test("NASA proxy is read-only and cannot become a remote URL fetcher or private trade endpoint",()=>{
  const route=read("src/routes/earth.$filename.tsx");
  assert.match(route,/GET:async/);
  assert.match(route,/Cross-Origin-Resource-Policy/);
  assert.match(route,/AbortSignal\.timeout/);
  assert.doesNotMatch(route,/params\.(url|host|target)|userInputUrl|placeOrder|privateKey|SUPABASE_SERVICE_ROLE|api\.binance\.com/);
});

test("Vite materializes verified NASA PNGs before publicDir copy for reliable Render delivery",()=>{
  const config=read("vite.config.ts");
  const ignores=read(".gitignore");
  assert.match(config,/eyeNasaAssetsPlugin/);
  assert.match(config,/async configResolved\(config\)/);
  assert.match(config,/prepareNasaBuildAssets\(config\.root\)/);
  assert.match(config,/verifiedNasaPng/);
  assert.match(config,/2048&&data\.getUint32\(20,false\)===1024/);
  assert.match(config,/NASA SVS public texture/);
  assert.match(ignores,/public\/earth\/\*\.png/);
  assert.doesNotMatch(config,/dynamicHost|clientSuppliedUrl|privateKey/);
});

test("Global globe falls back to geographic rendering on missing source textures",()=>{
  const image=read("src/components/world/veto-earth-imagery.ts");
  const world=read("src/components/world/veto-world-eye.tsx");
  assert.match(image,/image\.onerror = \(\) => finish\(null\)/);
  assert.match(image,/finish\(null\)/);
  assert.match(world,/loadEarthImagery\(\)\.then/);
});
