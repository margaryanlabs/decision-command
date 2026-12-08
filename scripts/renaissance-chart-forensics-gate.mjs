import {spawnSync} from "node:child_process";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const suites=[
 "tests/veto-renaissance-copilot-selected-range.test.mjs",
 "tests/veto-renaissance-exact-candle-evidence.test.mjs",
 "tests/veto-renaissance-range-evidence-navigation.test.mjs",
 "tests/veto-renaissance-native-range-overlay.test.mjs",
 "tests/veto-renaissance-native-candle-inspector.test.mjs",
 "tests/veto-renaissance-candle-forensics.test.mjs",
 "tests/veto-renaissance-historical-forensics-integration.test.mjs",
 "tests/veto-renaissance-forensics-structure-fixture.test.mjs",
 "tests/veto-renaissance-native-inspector-pin.test.mjs",
 "tests/veto-renaissance-application-gate.test.mjs",
];
const git=(args)=>{
 const result=spawnSync("git",args,{cwd:root,encoding:"utf8"});
 if(result.error||result.status!==0)throw new Error("Git gate failed: "+args.join(" "));
 return result.stdout.trim();
};
try{
 const expected=process.argv[2];
 if(process.argv.length!==3||!expected||!/^[0-9a-f]{40}$/.test(expected))throw new Error("Provide the exact expected 40-character commit SHA");
 const actual=git(["rev-parse","HEAD"]);
 if(actual!==expected)throw new Error("Unexpected checkout: "+actual+" (expected "+expected+")");
 if(git(["status","--porcelain","--untracked-files=normal"]))throw new Error("Checkout must be clean before testing");
 git(["ls-files","--error-unmatch","--",...suites]);
 console.log("FORENSICS GATE: exact checkout "+actual+"; "+suites.length+" suites; no npm installation");
 const run=spawnSync(process.execPath,["--experimental-strip-types","--test",...suites],{cwd:root,stdio:"inherit"});
 if(run.error||run.status!==0)throw new Error("Forensics test execution failed: "+(run.error?.message??run.signal??run.status));
 if(git(["rev-parse","HEAD"])!==expected||git(["status","--porcelain","--untracked-files=normal"]))throw new Error("Checkout changed during gate");
 console.log("FORENSICS GATE PASS — analytical scope only; not full build or browser acceptance");
}catch(error){console.error("FORENSICS GATE BLOCKED: "+error.message);process.exitCode=1;}
