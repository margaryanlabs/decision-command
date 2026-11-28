/**
 * Build a reproducible, source-pinned Supabase QA Edge Function package.
 *
 * Does not deploy, change configuration, connect to a production project,
 * create a scheduler, or enable any Paper run. Output goes to an explicit
 * local directory; never writes back into tracked source files.
 *
 * node scripts/package-veto-helix-qa-edge.mjs ./dist/helix-paper-qa
 */
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {join,resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const arg=process.argv[2];
if(!arg||arg.startsWith("-"))throw Error("Explicit output directory required");
const output=resolve(arg);
if(output===root||root.startsWith(output+"/")||output.includes("/supabase/functions/"))
  throw Error("Refusing to overwrite project root or tracked Edge files");
const assets=[
  ["index.ts","supabase/functions/veto-helix-paper-worker/index.ts"],
  ["veto-helix-binance-feed.ts","src/domain/veto-helix-binance-feed.ts"],
  ["veto-helix-funding-feed.ts","src/domain/veto-helix-funding-feed.ts"],
  ["veto-helix-funding-staging.ts","src/domain/veto-helix-funding-staging.ts"],
  ["veto-helix-research.ts","src/domain/veto-helix-research.ts"],
  ["veto-helix-paper-simulator.ts","src/domain/veto-helix-paper-simulator.ts"],
  ["veto-helix-paper-input.ts","src/domain/veto-helix-paper-input.ts"],
  ["veto-helix-paper-recovery.ts","src/domain/veto-helix-paper-recovery.ts"],
  ["veto-helix-risk-mandate.ts","src/domain/veto-helix-risk-mandate.ts"],
  ["veto-helix-runtime-risk.ts","src/domain/veto-helix-runtime-risk.ts"],
];
const imports=new Map([
  ["../../../src/domain/veto-helix-binance-feed.ts","./veto-helix-binance-feed.ts"],
  ["../../../src/domain/veto-helix-funding-feed.ts","./veto-helix-funding-feed.ts"],
  ["../../../src/domain/veto-helix-funding-staging.ts","./veto-helix-funding-staging.ts"],
  ["../../../src/domain/veto-helix-research.ts","./veto-helix-research.ts"],
  ["../../../src/domain/veto-helix-paper-simulator.ts","./veto-helix-paper-simulator.ts"],
  ["../../../src/domain/veto-helix-paper-recovery.ts","./veto-helix-paper-recovery.ts"],
  ["../../../src/domain/veto-helix-runtime-risk.ts","./veto-helix-runtime-risk.ts"],
]);
const contents=[];
for(const [name,location] of assets){
  let content=await readFile(join(root,location),"utf8");
  if(name==="index.ts"){
    for(const [before,after] of imports){
      if(!content.includes(before))throw Error("Missing expected source import: "+before);
      content=content.replaceAll(before,after);
    }
    if(!content.includes('HELIX_QA_ONLY="https://gwkuwnjwlquolcnwlxug.supabase.co"')||
      !content.includes('Deno.env.get("HELIX_PAPER_ENABLED")!=="true"')||
      !content.includes('Deno.env.get("HELIX_PAPER_MODE")!=="PROSPECTIVE_PAPER"')||
      content.includes("https://zomtqhwbkzvgbaxfzxvs.supabase.co"))
      throw Error("Refusing QA bundle: environment safety pin missing");
  }
  if(/(?:secretKey|privateKey|BEGIN PRIVATE KEY|sk_live_)/i.test(content))
    throw Error("Credential-like content detected in "+name);
  contents.push({name,content,sha256:createHash("sha256").update(content).digest("hex")});
}
await mkdir(output,{recursive:true});
for(const file of contents)await writeFile(join(output,file.name),file.content,{flag:"w"});
const manifest={
  target:"veto-charts-release-qa",projectRef:"gwkuwnjwlquolcnwlxug",
  paperEnabledByPackage:false,hasScheduler:false,
  requiresPrivateSettings:["HELIX_PAPER_ENABLED","HELIX_PAPER_MODE","HELIX_PAPER_SCHEDULER_SECRET"],
  generatedFiles:contents.map(({name,sha256})=>({name,sha256})),
};
await writeFile(join(output,"helix-qa-package-manifest.json"),
  JSON.stringify(manifest,null,2)+"\n");
process.stdout.write("Prepared disabled HELIX QA bundle: "+output+"\n");
