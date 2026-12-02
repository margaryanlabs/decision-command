// Run on a full checkout with the referenced ADV and AI Git objects present.
// No network or writes. Missing objects are a HOLD, not an automatic fetch.
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {verifyLabsHandoff} from "./veto-ai-labs-handoff.mjs";
const m=JSON.parse(readFileSync(new URL("../docs/veto-ai/v3-labs-handoff.json",import.meta.url),"utf8"));
const valid=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
if(![m.registryBlob,m.validatorBlob,m.sourceCommit].every(valid))throw Error("INVALID_PIN");
const read=(...args)=>execFileSync("git",args,{maxBuffer:4*1024*1024,stdio:["ignore","pipe","pipe"]});
try{
 const result=verifyLabsHandoff(m,read("cat-file","blob",m.registryBlob),read("cat-file","blob",m.validatorBlob),
  (rev,path)=>read("show",rev+":"+path));
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error("LABS_HANDOFF_HOLD",e.message);process.exitCode=1;}
