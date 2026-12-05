// Q048E: complete accumulated offline suites, no runtime or release admission.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve,dirname} from "node:path";
import {spawnSync} from "node:child_process";
const root=fileURLToPath(new URL("../../../",import.meta.url));
const localPins={
 "research/helix/q048d/native-acceptance.mjs":"847ce6a1e7492894cfe3361ca70e4220aa702924",
 "research/helix/q046a/receipt.json":"16f5512a68f9db7f2fc6a216e337f6e7c3e630da",
 "research/helix/q046a/receipt.test.mjs":"5e0340bf596a3c6bf63874eefbb23d39c6fae2e2",
 "research/helix/q047a/paper-qa.test.mjs":"bf2a2471bfbb32b70cd147b12e3ee338bc6de890",
 "supabase/functions/veto-helix-paper-worker/index.ts":"6c6ff90b9567a445abde6f63092285942f40ffc7",
 "research/helix/q044b/core_clock_adapter.py":"19e118a3e69cc0a3fd2ac9b95e84d943b852b949",
 "research/helix/q044b/test_core_clock_adapter.py":"c3addd226a0c50a72a501c9430ea79177d7a3a72",
 "research/helix/q048e/cross-language.test.mjs":"58876f5913c839dbb845cc8c33a0abf2200ea6b2"
};
const corePins={
 "veto_intelligence/__init__.py":"90debedadbb26cf267bce2f70e7029c7c2c90107",
 "veto_intelligence/historical.py":"7eed0c47ca4b95268663ece5e74fa4837a9abcc8",
 "veto_intelligence/canonical.py":"06004462aeb8261ba0e9c4ecbdb198385735283f"
};
const sentinelPin="b9c52369ff391c3d4a8af270bc3f32fc345e7ea3";
function check(path,expected){
 const data=readFileSync(path),actual=createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex");
 if(actual!==expected)throw Error("PIN_MISMATCH "+path);
}
function run(exe,args){
 const p=spawnSync(exe,args,{cwd:root,stdio:"inherit",timeout:60000});
 if(p.error||p.signal||p.status!==0)throw Error("NATIVE_ACCEPTANCE_FAILED");
}
try{
 const [coreRoot,sentinel,python="python3"]=process.argv.slice(2);
 if(!coreRoot||!sentinel||process.argv.length>5)throw Error("PINNED_DEPENDENCIES_REQUIRED");
 const c=resolve(coreRoot),s=resolve(sentinel);
 for(const [p,h] of Object.entries(localPins))check(resolve(root,p),h);
 for(const [p,h] of Object.entries(corePins))check(resolve(c,p),h);
 check(s,sentinelPin);
 run(process.execPath,["research/helix/q048d/native-acceptance.mjs",s]);
 run(process.execPath,["--experimental-strip-types","--test","research/helix/q046a/receipt.test.mjs","research/helix/q047a/paper-qa.test.mjs"]);
 const pyTest=resolve(root,"research/helix/q044b/test_core_clock_adapter.py");
 run(python,["-I","-B","-S","-c",'import sys,runpy;sys.path[:0]=sys.argv[1:3];runpy.run_path(sys.argv[3],run_name="__main__")',dirname(pyTest),c,pyTest]);
 run(process.execPath,["research/helix/q048e/cross-language.test.mjs",c,s,python]);
 console.log(JSON.stringify({classification:"ACCUMULATED_NATIVE_OFFLINE_SUITES_PASS",testFiles:18,pinnedInputs:50,node:process.version,paperAuthorized:false,liveAuthorized:false}));
}catch(e){console.error(String(e));process.exitCode=1;}
