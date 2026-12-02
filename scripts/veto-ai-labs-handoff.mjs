// Read-only handoff validation. No registry mutation or promotion.
import {createHash} from "node:crypto";
export const gitBlobSha=bytes=>createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const path=x=>typeof x==="string"&&/^(src\/domain\/[a-z0-9-]+\.ts|tests\/[a-z0-9-]+\.test\.mjs)$/.test(x);
export function verifyLabsHandoff(m,registryBytes,validatorBytes,readSource){
 if(m?.version!=="veto-ai-v3-labs-handoff-v1"||m.scope!=="SOURCE_ONLY"||
 !sha(m.sourceCommit)||!sha(m.registryBlob)||!sha(m.validatorBlob)||
 ["runtimeVerified","scientificValidation","commercialValidation","executionAuthority"].some(k=>m[k]!==false)||
 !Array.isArray(m.entries)||!m.entries.length||m.entries.length>64)throw Error("INVALID_HANDOFF");
 if(gitBlobSha(registryBytes)!==m.registryBlob||gitBlobSha(validatorBytes)!==m.validatorBlob)throw Error("REGISTRY_REVISION_MISMATCH");
 const registry=JSON.parse(registryBytes.toString("utf8"));
 if(registry.schemaVersion!==1||!Array.isArray(registry.entries))throw Error("INVALID_REGISTRY");
 const ids=new Set(registry.entries.map(e=>e.id)),seen=new Set(),checked=[];
 for(const e of m.entries){
  if(!ids.has(e.registryId)||e.relation!=="CONTRACT_CANDIDATE"||!path(e.path)||!path(e.testPath)||
    !e.path.startsWith("src/domain/")||!e.testPath.startsWith("tests/")||!sha(e.blobSha)||seen.has(e.path))throw Error("INVALID_MAPPING");
  if(gitBlobSha(readSource(m.sourceCommit,e.path))!==e.blobSha)throw Error("SOURCE_BLOB_MISMATCH");
  const test=readSource(m.sourceCommit,e.testPath);
  if(!test.length)throw Error("MISSING_TEST_SOURCE");
  seen.add(e.path);checked.push({registryId:e.registryId,path:e.path,testPath:e.testPath});
 }
 return {state:"SOURCE_HANDOFF_CHECKED",checked,registryEntries:ids.size,runtimeVerified:false,scientificValidation:false,commercialValidation:false,executionAuthority:false};
}
