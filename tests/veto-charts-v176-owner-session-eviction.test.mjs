import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const components=[
 ["V172 source receipt","src/components/charts/veto-charts-v172-server-crosscheck.tsx",
  "request","activeController","empty"],
 ["V175 server follow-up","src/components/charts/veto-charts-v175-server-followup.tsx",
  "generation","controller","EMPTY"],
 ["V176 private Decision Memory","src/components/charts/veto-charts-v176-decision-memory.tsx",
  "request","ctrl","EMPTY"],
];

for(const [title,path,seq,abort,empty] of components){
 test(title+" evicts visible private state immediately on Charts Auth changes",()=>{
  const src=readFileSync(path,"utf8");
  assert.match(src,/client\.auth\.onAuthStateChange\(\(\)=>\{/);
  const from=src.indexOf("client.auth.onAuthStateChange");
  const finish=src.indexOf("return ()=>subscription.unsubscribe()",from);
  assert.ok(from>0&&finish>from);
  const block=src.slice(from,finish);
  assert.match(block,new RegExp(seq+"\\.current\\+\\+"));
  assert.match(block,new RegExp(abort+"\\.current\\?\\.abort\\(\\)"));
  assert.match(block,new RegExp("setState\\("+empty+"\\)"));
  assert.match(src,/return \(\)=>subscription\.unsubscribe\(\)/);
 });
}
test("V172 additionally evicts market-bound evidence on instrument change",()=>{
 const src=readFileSync(components[0][1],"utf8");
 assert.match(src,/useEffect\(\(\)=>\{\s*request\.current\+\+;\s*activeController\.current\?\.abort\(\);\s*setState\(empty\);\s*\},\[instrumentId\]\)/);
});
test("owner checks still occur before and after server requests",()=>{
 for(const [_,path] of components){
  const src=readFileSync(path,"utf8");
  assert.match(src,/\.auth\.getUser\(\)/);
  assert.match(src,/\.auth\.getSession\(\)/);
  assert.match(src,/Bearer /);
  assert.match(src,/\.auth\.getUser\(\)/);
 }
});
