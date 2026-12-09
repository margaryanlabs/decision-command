import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {todayResumeKey,readTodayResume,saveTodayResume,clearTodayResume} from "../src/domain/veto-today-resume.ts";
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222",now=1796688000000;
function fixture(){
 const map=new Map();
 return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
test("explicit owner preference never appears in another account",()=>{
 const s=fixture();
 assert.equal(saveTodayResume(s,A,"ETH","1h",now),true);
 assert.deepEqual(readTodayResume(s,A,now),{symbol:"ETH",interval:"1h",savedAt:now});
 assert.equal(readTodayResume(s,B,now),null);
 assert.equal(saveTodayResume(s,B,"BTC","4h",now),true);
 assert.equal(clearTodayResume(s,A),true);
 assert.equal(readTodayResume(s,A,now),null);
 assert.equal(readTodayResume(s,B,now)?.symbol,"BTC");
});
test("invalid owner, scope, clock and malformed records are rejected",()=>{
 const s=fixture();
 for(const owner of [null,undefined,"guest","../owner",{}])assert.equal(saveTodayResume(s,owner,"BTC","1h",now),false);
 for(const [symbol,interval] of [["BTC&secret=x","1h"],["BTC","invalid"],["BTC",null],[null,"1h"]])assert.equal(saveTodayResume(s,A,symbol,interval,now),false);
 assert.equal(saveTodayResume(s,A,"BTC","1h",NaN),false);
 for(const raw of ["{",JSON.stringify({symbol:"BTC",interval:"1h",savedAt:now,secret:"x"}),"x".repeat(513),JSON.stringify({symbol:"BTC",interval:"1h",savedAt:now+1})]){
  s.setItem(todayResumeKey(A),raw);assert.equal(readTodayResume(s,A,now),null);
 }
 assert.equal(saveTodayResume(s,A,"BTC","1h",now),true);
 assert.equal(readTodayResume(s,A,now+30*86400000+1),null);
});
test("storage failures do not report success",()=>{
 const s={getItem:()=>{throw Error("denied")},setItem:()=>{throw Error("denied")},removeItem:()=>{throw Error("denied")}};
 assert.equal(saveTodayResume(s,A,"BTC","1h",now),false);
 assert.equal(readTodayResume(s,A,now),null);
 assert.equal(clearTodayResume(s,A),false);
 assert.equal(saveTodayResume({setItem:()=>{},getItem:()=>null},A,"BTC","1h",now),false);
});
test("Today UI has explicit owner and replay guards, not a shared chart storage import",()=>{
 const read=p=>readFileSync(new URL("../src/components/charts/"+p,import.meta.url),"utf8");
 const chart=read("veto-charts-experience.tsx"),account=read("veto-charts-account.tsx"),ui=read("veto-today-resume.tsx"),brief=read("veto-account-market-brief.tsx");
 const continuity='currentContinuityAllowed(replay,requestedClose??linkedReplayClose,selectedIdentityReady&&!linkedReplayError&&!savedMarketLinkError)';
 assert.ok(chart.includes('memberOwnerId&&'+continuity+'&&!extendedResearch&&<VetoSaveTodayResume'));
 assert.ok(chart.includes('memberExperienceEnabled && '+continuity+' && <a className="vcom-chart-share-idea"'));
 assert.equal(chart.split(continuity).length-1,5);
 assert.ok(account.includes('useTodayResume(member?.user.id??null)'));
 assert.ok(ui.includes('verified.data.user?.id!==owner'));
 assert.ok(ui.includes('generation.current!==request'));
 assert.ok(ui.includes('snapshot?.owner===owner'));
 assert.ok(!ui.includes("WORKSPACE_KEY"));
 assert.ok(brief.includes("data-today-market-coverage"));
 assert.ok(brief.includes("matched.slice(0, 5)"));
});
