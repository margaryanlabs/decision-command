import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isCurrentChartsMember} from "../src/domain/veto-charts-v133-owner-guard.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("V133 prevents stale A profile after logout, sign-in B or token revocation",()=>{
 assert.equal(isCurrentChartsMember(1,1,"A","A"),true);
 for(const args of [
  [1,2,"A","A"],[1,2,"A","B"],[1,1,"A","B"],
  [1,1,"A",null],[1,1,"",""],[-1,-1,"A","A"],
  [Number.NaN,1,"A","A"],
 ])assert.equal(isCurrentChartsMember(...args),false);
});
test("V133 profile reader rechecks real Supabase user AFTER reading owner rows",()=>{
 const src=read("src/components/charts/veto-charts-account.tsx");
 const verify=src.indexOf("const verified=await client.auth.getUser();");
 const commit=src.indexOf("setMember({",verify);
 assert.ok(verify>0&&commit>verify);
 assert.match(src,/isCurrentChartsMember\(generation,authGenerationRef.current/);
 assert.match(src,/const latest=\+\+authGenerationRef.current/);
 assert.match(src,/const nextOwner=session\?\.user\?\.id\?\?null;/);
 assert.match(src,/const ownerChanged=authOwnerRef\.current!==nextOwner;/);
 assert.match(src,/authOwnerRef\.current=nextOwner;/);
 assert.match(src,/setMember\(previous=>previous\?\.user\.id===nextOwner\?previous:null\)/);
 assert.match(src,/if\(ownerChanged\|\|!nextOwner\)\{\s*setName\(""\);setSymbol\(""\);setSelectedBotRunId\(null\);setPaperStrategy\(null\);/);
 assert.match(src,/if\(!active\|\|latest!==authGenerationRef.current\)return/);
 // Private UI and owner-scoped forms must be withdrawn before network logout.
 assert.match(src,/authGenerationRef\.current\+\+;\s*authOwnerRef\.current=null;\s*setMember\(null\);\s*setName\(""\);setSymbol\(""\);\s*setSelectedBotRunId\(null\);setPaperStrategy\(null\);setLegacyExchangeOpen\(false\);\s*const \{error:e\}=await client\.auth\.signOut\(\);/);
});
