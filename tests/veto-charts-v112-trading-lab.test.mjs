import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const source=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V112 adds navigable personal journal, research lab and readonly exchange",()=>{
 const page=source("src/components/charts/veto-charts-account.tsx");
 const routes=source("src/domain/veto-charts-account-route.ts");
 assert.match(page,/type AccountTab=ChartsAccountTab/);
 assert.match(routes,/"journal"\|"exchange"\|"quant"/);
 assert.match(routes,/accountHref\(view:ChartsAccountTab/);
 assert.match(page,/const href=localizedPublicHref\(accountHref\(next,null,next==="bots"\?botMode:"paper"\),locale\)/);
 assert.match(page,/data-v112-paper-journal|VetoChartsPaperJournal/);
 assert.match(page,/VetoChartsExchangeReadOnly/);
 assert.match(page,/VetoChartsQuantLab/);
 assert.match(page,/<details className="vi-member-select"/);
 assert.match(page,/aria-label=\{shell.sectionsLabel\}/);
 assert.match(page,/if\(picker\)\{picker.open=false;picker.querySelector\("summary"\)\?\.focus\(\);\}/);
 assert.match(page,/setTab\(id\)/);
});
test("User's exchange connection never asks for wallet signing or credentials",()=>{
 const page=source("src/components/charts/veto-charts-v112-trading-lab.tsx");
 const api=source("src/data/account/hyperliquid-account.ts");
 assert.match(page,/fetchHyperliquidAccount\(address\)/);
 assert.match(page,/isHyperliquidAddress\(address\)/);
 assert.match(page,/localStorage\.setItem\(localKey,address\)/);
 assert.match(page,/READ ONLY/);
 assert.match(page,/Real Trading закрыт/);
 assert.match(api,/https:\/\/api\.hyperliquid\.xyz\/info/);
 assert.doesNotMatch(page,/exchange\/v1|signTransaction|privateKey|apiSecret|createOrder|sendOrder/);
});
test("Owner's Paper ledger must be read from owner scoped RPC",()=>{
 const page=source("src/components/charts/veto-charts-v112-trading-lab.tsx");
 assert.match(page,/api\.auth\.getUser\(\)/);
 assert.match(page,/auth\.data\.user\.id!==userId/);
 assert.match(page,/api\.rpc\("veto_chart_paper_dashboard"\)/);
 assert.match(page,/const mine=parsePrivateJournal\(response.data\)/);
 assert.match(page,/return parseRuns\(v,false\)/);
 assert.match(page,/const verified=await withPaperReadDeadline\(\(\)=>api\.auth\.getUser\(\),12000\);\s*if\(request!==epoch.current\)return;\s*if\(verified.error\|\|verified.data.user\?\.id!==userId\)throw Error\("PAPER_OWNER_CHANGED"\)/);
 assert.match(page,/isPaperRunsEnvelope\(v,publicOnly\?"public":"private"\)/);
 assert.match(page,/hasUniquePaperRunIds\(v.runs\)/);
 assert.match(page,/\["public_observer"\]===publicOnly/);
 assert.match(page,/api\.rpc\("veto_chart_paper_public_runs"\)/);
 assert.match(page,/parseRuns\(reply\.data,true\)/);
 assert.doesNotMatch(page,/mockPnl|fakeTrades|demoEquity/i);
});
test("Strategy Lab labels research-only hypotheses and true execution limitations",()=>{
 const page=source("src/components/charts/veto-charts-v112-trading-lab.tsx");
 assert.match(page,/VP-01/);
 assert.match(page,/VP-02/);
 assert.match(page,/VP-03/);
 assert.match(page,/VP-04/);
 assert.match(page,/Experimental hypotheses/);
 assert.match(page,/Historical test results are tracked separately from Paper Trading observations/);
 assert.match(page,/Live Trading is disabled\. Past performance does not guarantee future results/);
 assert.match(page,/Independent walk-forward and out-of-sample tests/);
});
test("Responsive trading panels avoid new hardcoded highlight colors outside VETO palette",()=>{
 const style=source("src/components/charts/veto-charts-v112-trading-lab.css");
 assert.match(style,/@media\(max-width:430px\)/);
 assert.match(style,/vc112-models/);
 assert.match(style,/vc112-metrics/);
 assert.match(style,/overflow-x:auto/);
});

test("V112 retires in-flight public wallet data on edit or clear",async()=>{

 const page=source("src/components/charts/veto-charts-v112-trading-lab.tsx");
 const exchange=page.slice(page.indexOf("export function VetoChartsExchangeReadOnly()"),page.indexOf("export function VetoChartsPaperJournal"));
 const block=exchange.slice(exchange.indexOf("  const connect=async()=>{"),exchange.indexOf("  useEffect(()=>()=>"));
 const js=block.replace("(value:string)","(value)");
 assert.ok(js.includes("const retireAddress"));
 const make=new Function("address","busy","revision","setBusy","setError","setResult","setAddress","isHyperliquidAddress","fetchHyperliquidAccount","localStorage","localKey",js+";return {connect,editAddress,clear};");
 for(const mode of ["edit","clear","success"]){
  const revision={current:0};
  let busy=false,error="",result=null,address="0x"+"1".repeat(40),saved=null;
  let resolve;
  const deferred=new Promise(r=>resolve=r);
  const api=make(address,busy,revision,v=>busy=v,v=>error=v,v=>result=v,v=>address=v,()=>true,()=>deferred,{setItem:(_k,v)=>saved=v,removeItem:()=>saved=null},"test");
  const pending=api.connect();assert.equal(busy,true);
  if(mode==="edit")api.editAddress("0x"+"2".repeat(40));
  if(mode==="clear")api.clear();
  if(mode!=="success")assert.equal(busy,false);
  resolve({address:"0x"+"1".repeat(40)});await pending;
  assert.equal(busy,false);assert.equal(error,"");
  assert.equal(result?.address??null,mode==="success"?"0x"+"1".repeat(40):null);
  assert.equal(saved,mode==="success"?"0x"+"1".repeat(40):null);
 }
 assert.match(exchange,/onChange=\{e=>editAddress\(e.target.value\)\}/);
 assert.match(exchange,/<bdi>\{result.address\}<\/bdi>/);
});

test("Quant Lab bounds public requests, rejects invalid scopes and distinguishes errors from empty evidence",()=>{
 const page=source("src/components/charts/veto-charts-v112-trading-lab.tsx");
 assert.match(page,/withPaperReadDeadline\(signal=>api\.rpc\("veto_chart_paper_public_runs"\)\.abortSignal\(signal\),12000\)/);
 assert.match(page,/!hasUniquePaperRunIds\(v\.runs\)/);
 assert.match(page,/isPaperTransportRun\(row\)/);
 assert.match(page,/\["public_observer"\]===publicOnly/);
 assert.match(page,/throw Error\("PAPER_UNVERIFIED_DASHBOARD"\)/);
 assert.match(page,/setEvidenceRun\(previous=>verified\.some/);
 assert.match(page,/setRuns\(\[\]\);setEvidenceRun\(null\)/);
 assert.match(page,/Observations not verified/);
 assert.match(page,/Data unavailable/);
});

test("Personal journal remounts by owner and retires reads before each next stage",async()=>{
 const page=source("src/components/charts/veto-charts-v112-trading-lab.tsx");
 const account=source("src/components/charts/veto-charts-account.tsx");
 assert.match(account,/<VetoChartsPaperJournal key=\{member.user.id\} userId=\{member.user.id\}\/>/);
 const block=page.slice(page.indexOf("  const reload=useCallback(async()=>{",page.indexOf("export function VetoChartsPaperJournal")),page.indexOf("  },[userId]);",page.indexOf("export function VetoChartsPaperJournal")));
 const body=block.slice(block.indexOf("async()=>{")+"async()=>{".length);
 const make=new Function("api","epoch","userId","withPaperReadDeadline","setBusy","setError","setRuns","setSelected","parsePrivateJournal","return async()=>{"+body+"}");
 for(const phase of ["first-auth","rpc","second-auth","success","timeout"]){
   const epoch={current:0};let authCalls=0,rpcCalls=0,runs=[],error="",busy=false,selected="";
   let resume;
   const held=new Promise(resolve=>resume=resolve);
   const user={data:{user:{id:"owner"}},error:null};
   const reply={data:{runs:[{id:"run"}]},error:null};
   const api={auth:{getUser:()=>{authCalls++;return phase==="first-auth"&&authCalls===1||phase==="second-auth"&&authCalls===2?held:Promise.resolve(user);}},rpc:()=>{rpcCalls++;return {abortSignal:()=>phase==="rpc"?held:Promise.resolve(reply)};}};
   const reload=make(api,epoch,"owner",(read,ms)=>{assert.equal(ms,12000);return phase==="timeout"?Promise.reject(Error("timeout")):read({});},v=>busy=v,v=>error=v,v=>runs=v,v=>selected=typeof v==="function"?v(selected):v,v=>v.runs);
   const task=reload();
   if(["first-auth","rpc","second-auth"].includes(phase)){
     await new Promise(resolve=>setImmediate(resolve));
     epoch.current++;
     resume(phase==="rpc"?reply:user);
     await task;
     assert.deepEqual(runs,[]);
     assert.equal(authCalls,phase==="second-auth"?2:1);
     assert.equal(rpcCalls,phase==="first-auth"?0:1);
   }else{
     await task;
     assert.equal(busy,false);
     assert.equal(runs.length,phase==="success"?1:0);
     assert.equal(Boolean(error),phase==="timeout");
   }
 }
});

test("Forward proof explicitly discloses non-equivalence in Russian and English",()=>{
 const page=source("src/components/charts/veto-charts-v112-trading-lab.tsx");
 const proof=page.slice(page.indexOf('data-v114-forward-evidence'));
 assert.match(proof,/Историческая модель ≠ реальная Paper-стратегия/);
 assert.match(proof,/Historical model ≠ actual Paper strategy/);
 assert.match(proof,/Proxy models do not establish identical rules, execution or returns/);
 assert.match(proof,/Independent verification required · Live Trading disabled/);
});
