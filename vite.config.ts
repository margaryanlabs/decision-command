import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, type Plugin } from "vite";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import tsConfigPaths from "vite-tsconfig-paths";

const gitSha =
  process.env["VITE_GIT_SHA"] ??
  process.env["VERCEL_GIT_COMMIT_SHA"] ??
  process.env["GITHUB_SHA"] ??
  "";
const deployEnv =
  process.env["VITE_DEPLOY_ENV"] ??
  process.env["VERCEL_ENV"] ??
  (process.env["NODE_ENV"] === "production" ? "production" : "development");
const release = process.env["VITE_VETO_RELEASE"] ?? "";
const buildAt = process.env["VITE_BUILD_AT"] ?? new Date().toISOString();

const chartsProductSite = process.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true";
const crawlerRouteRules = chartsProductSite ? {
  "/research/**": { headers: { "X-Robots-Tag": "noindex, nofollow" } },
  "/intelligence/**": { headers: { "X-Robots-Tag": "noindex, nofollow" } },
} : {};

/**
 * NASA SVS historical Earth textures are materialized at BUILD time.
 * Runtime Render instances must not depend on NASA origin reachability to
 * render the globe. These files remain ignored local build artifacts.
 */
const eyeNasaAssetSources = [
  {file:"blue-marble.png",
    url:"https://svs.gsfc.nasa.gov/vis/a000000/a002900/a002915/bluemarble-2048.png"},
  {file:"city-lights.png",
    url:"https://svs.gsfc.nasa.gov/vis/a000000/a002900/a002916/earthatnight-2048.png"}
] as const;
const nasaPngSignature=[137,80,78,71,13,10,26,10] as const;
function verifiedNasaPng(bytes:Uint8Array):boolean{
  if(bytes.byteLength<100_000||bytes.byteLength>3_000_000)return false;
  for(let i=0;i<nasaPngSignature.length;i++){
    if(bytes[i]!==nasaPngSignature[i])return false;
  }
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  return data.getUint32(16,false)===2048&&data.getUint32(20,false)===1024;
}
let nasaPreparePromise:Promise<void>|null=null;
async function prepareNasaBuildAssets(root:string):Promise<void>{
  const destination=join(root,"public","earth");
  await mkdir(destination,{recursive:true});
  // Sequential source requests: NASA may rate-limit parallel builders.
  for(const item of eyeNasaAssetSources){
    const output=join(destination,item.file);
    try{
      if(verifiedNasaPng(await readFile(output)))continue;
    }catch{ /* no valid local texture */ }
    let downloaded=false;
    let lastError="unknown";
    for(let attempt=0;attempt<2&&!downloaded;attempt++){
      try{
        const response=await fetch(item.url,{
          cache:"no-store",signal:AbortSignal.timeout(9000),
          headers:{"Accept":"image/png","User-Agent":"VETO-EYE/1.0 NASA SVS public texture"}
        });
        if(!response.ok)throw Error("NASA_SOURCE_HTTP_"+response.status);
        const size=Number(response.headers.get("content-length")??"0");
        if(size>3_000_000)throw Error("NASA_SOURCE_OVERSIZED");
        const bytes=new Uint8Array(await response.arrayBuffer());
        if(!verifiedNasaPng(bytes))throw Error("NASA_SOURCE_INVALID_PNG");
        await writeFile(output,bytes);
        console.info("[VETO_EYE_NASA_BUILD] verified_fetch",item.file,bytes.byteLength);
        downloaded=true;
      }catch(error){
        lastError=error instanceof Error
          ?error.name+":"+error.message.slice(0,80):"unknown";
        if(attempt===0)await new Promise(resolve=>setTimeout(resolve,650));
      }
    }
    if(downloaded)continue;
    // cURL uses a different TLS/HTTP stack, useful on Render build networks
    // where Node's undici occasionally fails despite a public HTTPS source.
    try{
      const {execFile}=await import("node:child_process");
      const {promisify}=await import("node:util");
      const {unlink}=await import("node:fs/promises");
      const temp=output+".download";
      await promisify(execFile)("curl",[
        "--fail","--location","--silent","--show-error","--retry","2",
        "--connect-timeout","7","--max-time","20",
        "--output",temp,item.url
      ],{timeout:28000});
      const result=await readFile(temp);
      await unlink(temp).catch(()=>{});
      if(!verifiedNasaPng(result))throw Error("NASA_SOURCE_INVALID_PNG");
      await writeFile(output,result);
      console.info("[VETO_EYE_NASA_BUILD] verified_curl",item.file,result.byteLength);
      downloaded=true;
    }catch(error){
      lastError+="; curl="+(error instanceof Error
        ?error.name+":"+error.message.slice(0,80):"unknown");
    }
    if(!downloaded){
      // Do not silently treat absent global imagery as a successful image QA.
      console.warn("[VETO_EYE_NASA_BUILD] unavailable",item.file,lastError);
    }
  }
}
const eyeNasaAssetsPlugin:Plugin={
  name:"veto-eye-nasa-build-assets",
  apply:"build",
  async configResolved(config){
    if(!nasaPreparePromise)nasaPreparePromise=prepareNasaBuildAssets(config.root);
    await nasaPreparePromise;
  }
};

export default defineConfig({
  plugins: [
    tanstackStart(),
    nitro({
      compressPublicAssets: chartsProductSite ? { gzip: true, brotli: true } : false,
      routeRules: crawlerRouteRules,
      plugins: [
        "./plugins/charts-paper-research.ts",
        "./plugins/helix-research-qa.ts",
        "./src/lib/telegram/plugin.ts",
      ],
    }),
    viteReact(), tailwindcss(), tsConfigPaths(), eyeNasaAssetsPlugin,
  ],
  define: {
    "import.meta.env.VITE_VETO_RELEASE": JSON.stringify(release),
    "import.meta.env.VITE_GIT_SHA": JSON.stringify(gitSha),
    "import.meta.env.VITE_DEPLOY_ENV": JSON.stringify(deployEnv),
    "import.meta.env.VITE_BUILD_AT": JSON.stringify(buildAt),
  },
});
