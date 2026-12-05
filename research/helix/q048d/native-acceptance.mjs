// Q048D: exact pinned subset, not an execution or release gate.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {spawnSync} from "node:child_process";
const root=fileURLToPath(new URL("../../../",import.meta.url));
const pins=Object.freeze({
 "research/helix/q004c/risk-exit.mjs":"9c797905d08e0e1db9c034be7894da4098c17b7d",
 "research/helix/q043b/cost-resilience.mjs":"04c4db17bf63fee245d528509e8f913417325a74",
 "research/helix/q044a/crisis-context.mjs":"e87973cee580992a153f512414f447dac02111c2",
 "research/helix/q044a/crisis-context.test.mjs":"a00c50fb2b4c6fa5620fb137dc0a6a9724fb4b36",
 "research/helix/q044b/fusion.mjs":"5dffc76cca5f7a13a98bf80abe675df1811f48a7",
 "research/helix/q044b/fusion.test.mjs":"a197da282af138f7b8f8d0f03cab3cef8b70c62b",
 "research/helix/q044c/early-regime.mjs":"42be5f71df5ebc0fefbe4f41a0617fb36bea987f",
 "research/helix/q044c/early-regime.test.mjs":"9241a3c77a7b9a2ca284b9446e8990012f8fc67a",
 "research/helix/q044d/adaptive-selector.mjs":"c2e175710c812ebd7364f11983a96fbb3a22beef",
 "research/helix/q044d/adaptive-selector.test.mjs":"d749a1fadeb631949e5e1f468a12542843ac3051",
 "research/helix/q044e/dynamic-stop.mjs":"7e541b501a159207cd5b1dd239529a0e8fac8947",
 "research/helix/q044e/dynamic-stop.test.mjs":"cf0c77c9466396c683b6b8c232af29e9c89ea3bc",
 "research/helix/q044f/execution-cost.mjs":"c99caa54021cb5ea88dd54896a46c9fb3996f35f",
 "research/helix/q044f/execution-cost.test.mjs":"f7a4bee5ad605a7c8e8a45ef451d7c662cf81e41",
 "research/helix/q011f/validation.mjs":"8e2ddc789b4cb3ebb10750d50e40ee84616f6c3f",
 "research/helix/q012f/ledger.mjs":"46cbcc4d068ff4c7c0f0ce679ba3e519557a0c7c",
 "research/helix/q015e/inference.mjs":"8928b776f7b91bbcc12b7a3f6dcd884174d7a04e",
 "research/helix/q045a/validation.mjs":"ea6a66ccfcc49ec2e044b98af0fbf286dbf9353d",
 "research/helix/q045a/validation.test.mjs":"5e7806ae634b6e319a3e3447c1075a307a36a369",
 "research/helix/q046a/replay.mjs":"47eb64e0cae7d6b50f58c58eea66bab19d8ba4bf",
 "research/helix/q047a/isolated-replay.mjs":"0b25e4fac9d60abf81e7680a6715eea74418d0cb",
 "research/helix/q047a/preflight.mjs":"6287c8e02f2150195668bd578a5d3ae4a2bc0ef7",
 "research/helix/q047a/replay-qa.test.mjs":"41540a92531f3beb5f64a3eb2939173f38e13f09",
 "research/helix/q047b/recovery-audit.mjs":"63a30c031cf4ba70f3d2ec29f4b8ea300a679423",
 "research/helix/q047b/recovery-audit.test.mjs":"9ce3cadc431eb8a97540ff2f992221f8be71e5da",
 "research/helix/q047b/qa-funding-null-guard.review.sql":"40599b0aa9338166b32c446cb18a7977a229deb3",
 "research/helix/q047c/transaction-oracle.mjs":"c5117a25890947dbf6c6bd6e4460e04f62a6b3cc",
 "research/helix/q047c/transaction-oracle.test.mjs":"347b64040a6b3c6ad3dd566280b7b792f5cd9673",
 "research/helix/q047d/journal.mjs":"4bb9a549610884d61e13f74197e4b9e778e54943",
 "research/helix/q047d/journal.test.mjs":"a29c6fd88ded5ea68208d3dc4ec090877d915c5e",
 "research/helix/q047e/release-gate.mjs":"bc4303b4637fd40446e47f2f688d43aa52044960",
 "research/helix/q047e/release-gate.test.mjs":"98c2c634843fe52ef7f21d879ea0923295f171fa",
 "research/helix/q048b/native-core.test.mjs":"f10e000857eaef98709ef61bd160d1abf37ce463",
 "research/helix/q048c/verified-cost.mjs":"48ab8c5ca03167305ba31bf5ebdec1af56fb4a0b",
 "research/helix/q048c/verified-cost.test.mjs":"d12d1668051ecc7d10a6acfae91c20031cc58980",
 "src/domain/veto-helix-paper-input.ts":"212870287006ed69429cb549ea014971c855a735",
 "src/domain/veto-helix-paper-simulator.ts":"8b3e163b4d7c00b6c3cbc8fae1f64414d88f9c22",
 "src/domain/veto-helix-research.ts":"9c272bdaa01e212336d9670f5412ce84ec959de1"
});
const sentinelPin="b9c52369ff391c3d4a8af270bc3f32fc345e7ea3";
const fusion="research/helix/q044b/fusion.test.mjs";
function check(path,expected){
 const data=readFileSync(path),sha=createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex");
 if(sha!==expected)throw Error("PIN_MISMATCH "+path);
}
function run(args){
 const r=spawnSync(process.execPath,args,{cwd:root,stdio:"inherit",timeout:30000});
 if(r.error||r.signal||r.status!==0)throw Error("NATIVE_SUBSET_FAILED");
}
try{
 if(process.argv.length!==3)throw Error("SENTINEL_PINNED_FILE_REQUIRED");
 const sentinel=resolve(process.argv[2]);
 for(const [path,sha] of Object.entries(pins))check(resolve(root,path),sha);
 check(sentinel,sentinelPin);
 const tests=Object.keys(pins).filter(p=>p.endsWith(".test.mjs")&&p!==fusion);
 run(["--experimental-strip-types","--test",...tests]);
 run([fusion,sentinel]);
 console.log(JSON.stringify({classification:"PINNED_NATIVE_SUBSET_PASS",files:Object.keys(pins).length+1,testFiles:tests.length+1,node:process.version,paperAuthorized:false,liveAuthorized:false}));
}catch(e){console.error(String(e));process.exitCode=1;}
