// Q035F: research-only integration, frozen window. No external data access.
import {evaluateHoldout} from '../q035d/economics.mjs';
import {portfolio} from '../q035e/portfolio.mjs';
function integrated(rows,marks,evaluateHoldout,portfolio){
 const D=86400000,start=Date.UTC(2026,11,1),end=Date.UTC(2027,5,1),S=["BCHUSDT","DOGEUSDT","NEARUSDT"],ok=(v,m)=>{if(!v)throw Error(m)};
 ok(Array.isArray(rows)&&Array.isArray(marks),"COVERAGE");
 const dayMap=new Map(),canon=new Map();
 for(const m of marks){const k=m.symbol+"/"+m.t;ok(!dayMap.has(k),"DUPLICATE_MARK");dayMap.set(k,m);}
 function record(symbol,r){
  ok(Array.isArray(r)&&r.length>=8,"BAR");
  const k=symbol+"/"+r[0],v=JSON.stringify(r.slice(0,8));ok(!canon.has(k)||canon.get(k)===v,"INCONSISTENT_HISTORY");canon.set(k,v);
  if(r[0]>=start&&r[0]<end&&S.includes(symbol)){const m=dayMap.get(k);ok(m&&m.open===Number(r[1])&&m.close===Number(r[4]),"MARK_HISTORY_MISMATCH");}
 }
 for(const row of rows){
  const i=row.input;ok(i&&S.includes(i.symbol)&&i.contextSymbol==="BTCUSDT"&&Array.isArray(i.asset)&&Array.isArray(i.btc),"IDENTITY");
  for(const r of i.asset)record(i.symbol,r);for(const r of i.btc)record("BTCUSDT",r);
 }
 const ledger=evaluateHoldout(rows);
 const risk=portfolio(ledger,rows,marks,start,end);
 ok(ledger.executionAuthorized===false&&risk.executionAuthorized===false&&risk.runs.length===20,"BOUNDARY");
 return {classification:"Q035F_INTEGRATED_RESEARCH_ONLY_UNVERIFIED_EXTERNAL_INPUT",ledger,risk,uniqueInputBars:canon.size,externalSourcesVerified:false,holdoutActivated:false,executionAuthorized:false};
}
export function runIntegrated(rows,marks){return integrated(rows,marks,evaluateHoldout,portfolio);}
export function integrationTests(run){
 const D=86400000,start=Date.UTC(2026,11,1),end=Date.UTC(2027,5,1),S=["BCHUSDT","DOGEUSDT","NEARUSDT"],ok=(v,m)=>{if(!v)throw Error(m)};
 function fixture(){
  const history=new Map(),marks=[],rows=[];
  for(const [idx,s] of ["BTCUSDT",...S].entries()){
   let close=100;
   for(let t=start-33*D;t<end;t+=D){
    const i=(t-start)/D,open=close,shock=idx>0&&i>=-2&&((i+2+idx*3)%14===0),direction=idx===2?-1:1;
    close=open*Math.exp(shock?direction*.12:direction*(idx===0?0:.001)+(i%2===0?.0005:-.0005));
    const r=[t,open,Math.max(open,close),Math.min(open,close),close,1,t+D-1,shock?200:100];history.set(s+"/"+t,r);
    if(idx>0&&t>=start)marks.push({symbol:s,t,open,close});
   }
  }
  for(let t=start;t+3*D<end;t+=D)for(const s of S){
   const asset=[],btc=[];for(let k=33;k>=2;k--){asset.push(history.get(s+"/"+(t-k*D)).slice());btc.push(history.get("BTCUSDT/"+(t-k*D)).slice());}
   const exit=t+3*D,times=Array.from({length:9},(_,i)=>t+(i+1)*D/3);
   rows.push({input:{symbol:s,contextSymbol:"BTCUSDT",t,asset,btc},economics:{symbol:s,entryOpenTime:t,exitOpenTime:exit,entryOpen:history.get(s+"/"+t)[1],exitOpen:history.get(s+"/"+exit)[1],priceReceipt:"SYNTHETIC",scheduleReceipt:"SYNTHETIC",fundingReceipt:"SYNTHETIC",expectedSettlementTimes:times,funding:times.map(x=>({symbol:s,t:x,rate:.0001,mark:history.get(s+"/"+Math.floor(x/D)*D)[1]}))}});
  }return {rows,marks};
 }
 const f=fixture(),out=run(f.rows,f.marks),results=[];
 function check(name,condition){ok(condition,name);results.push({name,passed:true});}
 check("real admission to economics to portfolio",out.ledger.events.length>0&&out.risk.runs.length===20);
 check("all daily inputs accounted",out.ledger.counts.eligibleDays===f.rows.length&&out.ledger.counts.reserved+out.ledger.counts.noOpportunity+out.ledger.counts.opportunities===f.rows.length);
 check("candidate and cash controls",out.ledger.events.some(e=>e.neutral&&e.directions.candidate!==0)&&out.risk.runs.filter(r=>r.policy==="cash").every(r=>r.finalEquity===10000));
 check("long and short opportunities",out.ledger.events.some(e=>e.directions.candidate===1)&&out.ledger.events.some(e=>e.directions.candidate===-1));
 check("risk reconciles all scenarios",out.risk.runs.every(r=>Math.abs(r.finalEquity-10000-r.realized-r.funding+r.fees)<1e-6));
 check("repeat deterministic",JSON.stringify(run(f.rows,f.marks))===JSON.stringify(out));
 check("row and mark order invariant",JSON.stringify(run([...f.rows].reverse(),[...f.marks].reverse()))===JSON.stringify(out));
 check("synthetic result cannot authorize activation",!out.holdoutActivated&&!out.executionAuthorized&&!out.externalSourcesVerified);
 for(const [name,mut] of [["inconsistent repeated candle",f=>f.rows[3].input.asset[0][7]*=2],["inconsistent BTC context",f=>f.rows[1].input.btc[0][7]*=2],["marks contradict historical candle",f=>f.marks[0].close*=1.1],["missing full-window row",f=>f.rows.pop()],["missing mark",f=>f.marks.pop()],["invalid funding mark",f=>{const e=out.ledger.events[0];f.rows.find(r=>r.input.t===e.t&&r.input.symbol===e.symbol).economics.funding[0].mark=0}]]){
  const f=fixture();mut(f);let rejected=false;try{run(f.rows,f.marks)}catch{rejected=true}check(name,rejected);
 }
 return {results,summary:{dailyInputs:f.rows.length,marks:f.marks.length,uniqueInputBars:out.uniqueInputBars,opportunities:out.ledger.events.length,portfolioRuns:out.risk.runs.length,neutral:out.ledger.scenarios[0].neutral.n,holdoutActivated:false}};
}
