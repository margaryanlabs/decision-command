// Q048A pinned native acceptance subset; not a release gate or candidate lock.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
const root=fileURLToPath(new URL("../../../",import.meta.url));
const pinned=Object.freeze({
 "research/helix/q047c/transaction-oracle.mjs":"c5117a25890947dbf6c6bd6e4460e04f62a6b3cc",
 "research/helix/q047c/transaction-oracle.test.mjs":"347b64040a6b3c6ad3dd566280b7b792f5cd9673",
 "research/helix/q047d/journal.mjs":"4bb9a549610884d61e13f74197e4b9e778e54943",
 "research/helix/q047d/journal.test.mjs":"a29c6fd88ded5ea68208d3dc4ec090877d915c5e",
 "research/helix/q047e/release-gate.mjs":"bc4303b4637fd40446e47f2f688d43aa52044960",
 "research/helix/q047e/release-gate.test.mjs":"98c2c634843fe52ef7f21d879ea0923295f171fa"
});
function main(){
 for(const [path,expected] of Object.entries(pinned)){
  const data=readFileSync(new URL("../../../"+path,import.meta.url));
  const actual=createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex");
  if(actual!==expected)throw Error("PIN_MISMATCH "+path);
 }
 const tests=Object.keys(pinned).filter(p=>p.endsWith(".test.mjs"));
 const run=spawnSync(process.execPath,["--test",...tests],{cwd:root,stdio:"inherit",timeout:30000});
 if(run.error||run.status!==0||run.signal)throw Error("NATIVE_SUBSET_FAILED");
 console.log(JSON.stringify({classification:"PINNED_NATIVE_SUBSET_PASS",node:process.version,files:Object.keys(pinned).length,testFiles:tests.length,paperAuthorized:false,liveAuthorized:false}));
}
try{main();}catch(error){console.error(String(error));process.exitCode=1;}
