import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {isCurrentChartsMember} from "../src/domain/veto-charts-v133-owner-guard.ts";
test("owner/generation rejects an old A result after switching to B or signing out",()=>{
 assert.equal(isCurrentChartsMember(1,2,"A","B"),false);
 assert.equal(isCurrentChartsMember(1,2,"A","A"),false);
 assert.equal(isCurrentChartsMember(2,2,"A","B"),false);
 assert.equal(isCurrentChartsMember(2,2,"A",null),false);
 assert.equal(isCurrentChartsMember(2,2,"A","A"),true);
});
test("PCC profile and watch mutations cannot restore an obsolete member",()=>{
 const src=readFileSync(new URL("../src/components/charts/veto-charts-account.tsx",import.meta.url),"utf8");
 assert.doesNotMatch(src,/setMember\(\{\.\.\.member/);
 assert.match(src,/const verifyMutationOwner=async/);
 assert.match(src,/const ownerChanged=authOwnerRef.current!==nextOwner/);
 assert.match(src,/if\(ownerChanged\|\|!nextOwner\)/);
 assert.match(src,/previous\?\.token===telegram.token/);
 for(const name of ["saveName","changeLocale","modifyWatch"]){
  const start=src.indexOf("const "+name+"=async");
  const end=src.indexOf("\n  };",start);
  const body=src.slice(start,end);
  assert.ok((body.match(/await verifyMutationOwner\(generation,ownerId\)/g)??[]).length>=2,name);
 }
});
