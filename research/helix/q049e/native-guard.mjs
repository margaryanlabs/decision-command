// Native local QA guard; not a release authorization or source attestation.
import {createHash} from "node:crypto";
import {readFileSync,realpathSync,statSync} from "node:fs";
import {resolve,relative,isAbsolute,sep} from "node:path";
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
export function gitBlob(data){
 return createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex");
}
export function checkBlob(path,expected){
 if(!sha(expected))throw Error("INVALID_PIN "+path);
 if(!statSync(path).isFile())throw Error("NOT_FILE "+path);
 const data=readFileSync(path);
 if(gitBlob(data)!==expected)throw Error("PIN_MISMATCH "+path);
 return data;
}
export function checkLocalPins(root,pins){
 const base=realpathSync(root);
 if(!pins||Object.getPrototypeOf(pins)!==Object.prototype||!Object.keys(pins).length)throw Error("INVALID_PIN_SET");
 for(const [p,h] of Object.entries(pins)){
  if(!/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(p)||p.split("/").some(x=>x==="."||x===".."))throw Error("INVALID_PATH "+p);
  const target=resolve(base,p),actual=realpathSync(target),rel=relative(base,actual);
  if(actual!==target||!rel||rel===".."||rel.startsWith(".."+sep)||isAbsolute(rel))throw Error("PATH_ESCAPE_OR_ALIAS "+p);
  checkBlob(actual,h);
 }
 return Object.keys(pins).length;
}
