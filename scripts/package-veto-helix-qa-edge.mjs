/**
 * Build a reproducible, source-pinned Supabase QA Edge Function package.
 *
 * Does not deploy, change configuration, connect to a production project,
 * create a scheduler, or enable any Paper run. Output goes to an explicit
 * local directory; never writes back into tracked source files.
 *
 * mkdir -p dist
 * node scripts/package-veto-helix-qa-edge.mjs ./dist/helix-paper-qa
 */
import {readFile,writeFile,mkdir,realpath} from "node:fs/promises";
import {join,resolve,dirname,basename,relative,sep,isAbsolute} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";

const root=await realpath(resolve(dirname(fileURLToPath(import.meta.url)),".."));
const arg=process.argv[2];
if(!arg||arg.startsWith("-"))throw Error("Explicit output directory required");
const requested=resolve(arg);
// The parent must already exist. Resolve aliases before checking containment.
const output=join(await realpath(dirname(requested)),basename(requested));
const rel=relative(root,output);
const within=rel===""||(!isAbsolute(rel)&&rel!==".."&&!rel.startsWith(".."+sep));
if(within&&!rel.startsWith("dist"+sep))
  throw Error("Refusing output inside project outside dist");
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
      !content.includes('const HELIX_FUNDING_LEDGER_VERIFIED=false as const')||
      content.includes("https://zomtqhwbkzvgbaxfzxvs.supabase.co"))
      throw Error("Refusing QA bundle: environment safety pin missing");
  }
  if(/(?:secretKey|privateKey|BEGIN PRIVATE KEY|sk_live_)/i.test(content))
    throw Error("Credential-like content detected in "+name);
  contents.push({name,content,sha256:createHash("sha256").update(content).digest("hex")});
}
// Exclusive new directory and files: never overwrite an existing bundle or source.
await mkdir(output,{recursive:false});
for(const file of contents)await writeFile(join(output,file.name),file.content,{flag:"wx"});
const manifest={
  target:"veto-charts-release-qa",projectRef:"gwkuwnjwlquolcnwlxug",
  paperEnabledByPackage:false,hasScheduler:false,
  requiresPrivateSettings:["HELIX_PAPER_ENABLED","HELIX_PAPER_MODE","HELIX_PAPER_SCHEDULER_SECRET"],
  generatedFiles:contents.map(({name,sha256})=>({name,sha256})),
};
await writeFile(join(output,"helix-qa-package-manifest.json"),
  JSON.stringify(manifest,null,2)+"\n",{flag:"wx"});
process.stdout.write("Prepared disabled HELIX QA bundle: "+output+"\n");
