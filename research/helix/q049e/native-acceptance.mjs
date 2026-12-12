// Q049E pinned local native acceptance; never authorizes execution.
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {checkBlob,checkLocalPins} from "./native-guard.mjs";
const root=fileURLToPath(new URL("../../../",import.meta.url));
const local="research/helix/q049e/";
const manifestPin="bba15cd678cf1a6e8442692d1e922ce91a0e356c";
function run(args){
 const env={...process.env};delete env.NODE_OPTIONS;delete env.NODE_PATH;
 const p=spawnSync(process.execPath,args,{cwd:root,env,stdio:"inherit",timeout:120000});
 if(p.error||p.signal||p.status!==0)throw Error("NATIVE_SUITE_FAILED "+args.join(" "));
}
try{
 if(process.argv.length!==3)throw Error("PINNED_SENTINEL_FILE_REQUIRED");
 const manifest=JSON.parse(checkBlob(resolve(root,local+"native-manifest.json"),manifestPin).toString("utf8"));
 const sentinel=resolve(process.argv[2]);
 const count=checkLocalPins(root,{...manifest.pins,[local+"native-guard.mjs"]:"5a6ca3dce5856bd6f32d3826f8555f868a8444a8",[local+"native-guard.test.mjs"]:"04d82999ac631044ae4f6002a4a32a6922dc6658"});
 checkBlob(sentinel,manifest.external.sentinel.sha);
 const base=readFileSync(resolve(root,"research/helix/q046a/replay.mjs"),"utf8");
 const expected=base.replace("// Q046A offline-only harness. Never import into server dispatch.","// Q049B accounting-only controlled fork of Q046A blob "+manifest.pins["research/helix/q046a/replay.mjs"]+". Never import into server dispatch.")
 .replace("import {advanceHelixPaper,applyHelixPaperFunding,HELIX_PAPER_POLICY}","import {applyHelixPaperFunding,HELIX_PAPER_POLICY}")
 .replace("import {adaptiveObservation}",'import {advanceMarkedPaper} from "./marked-transition.mjs";\nimport {replayPreflight} from "../q047a/preflight.mjs";\nimport {adaptiveObservation}')
 .replace("export function replay({daily,four,minutes,funding,rows,crisisInput},mode,spread){","export function replayMarked(input,mode,spread){\n if(replayPreflight(input).status!==\"RESEARCH_INPUT_ACCEPTED\")throw Error(\"PREFLIGHT_VETO\");\n const {daily,four,minutes,funding,rows,crisisInput}=input;")
 .replace("advanceHelixPaper(run,q,verdict","advanceMarkedPaper(run,q,verdict");
 if(readFileSync(resolve(root,"research/helix/q049b/replay-marked.mjs"),"utf8")!==expected)throw Error("STATIC_FORK_MISMATCH");
 run(["--test",local+"native-guard.test.mjs"]);
 for(const t of manifest.tests){
  if(t.path.endsWith("/marked-transition.test.mjs"))run(["--experimental-strip-types","--test",t.path]);
  else run(["--experimental-strip-types",t.path,sentinel]);
 }
 console.log(JSON.stringify({classification:"PINNED_Q049_OFFLINE_SUITES_PASS",node:process.version,pinnedInputs:count+2,testFiles:manifest.tests.length+1,priorAssertions:565,newGuardAssertions:13,paperAuthorized:false,liveAuthorized:false}));
}catch(e){console.error(String(e));process.exitCode=1;}
