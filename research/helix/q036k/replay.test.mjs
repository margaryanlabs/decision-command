import { replay, summarize, admission } from './replay.mjs';
import assert from 'node:assert/strict';
function fixtures(window=1){
 const H=3600000,start=Date.UTC(2026,10,window===1?3:13),S=["BTCUSDT","ETHUSDT","SOLUSDT"];
 const archive={startTime:start,endTime:start+240*H-1,inputs:S.map(symbol=>({symbol,errors:[],klines:Array.from({length:240},(_,i)=>[start+i*H,"100","100","100","100","1",start+(i+1)*H-1,"100",1,"1","100","0"]),funding:Array.from({length:30},(_,i)=>({symbol,rateType:"Regular",fundingTime:start+i*8*H,fundingRate:"0",markPrice:"100"}))}))};
 const bybit=S.map(symbol=>({symbol,response:{retCode:0,result:{category:"linear",symbol,list:Array.from({length:240},(_,i)=>[String(start+(239-i)*H),"100","100","100","100","1","100"])}}}));
 return {archive,bybit};
}
function runTests(){
 const checks=[],assert=(v,m)=>{if(!v)throw Error(m)},test=(name,fn)=>{try{fn();checks.push({name,passed:true})}catch(e){checks.push({name,passed:false,error:String(e)})}},reject=fn=>{let thrown=false;try{fn()}catch(e){thrown=true}assert(thrown,"accepted bad data")};
 test("exact flat grid / all WAIT",()=>{const {archive,bybit}=fixtures();const e=replay(1,archive,bybit);assert(e.length===87&&e.every(x=>x.dirs.candidate===0&&x.outcomes[10].candidate.net===0),"flat");});
 test("catch-up sign / entry and exit turnover",()=>{const {archive,bybit}=fixtures();bybit[0].response.result.list[239-6][2]="102";bybit[0].response.result.list[239-6][4]="102";archive.inputs[0].klines[15].splice(1,4,"101","101","101","101");const e=replay(1,archive,bybit)[0];assert(e.dirs.candidate===1&&e.dirs.reverse===-1&&Math.abs(e.outcomes[10].candidate.net-79.9)<1e-8,"economics");});
 test("future signal mutation cannot change first decision",()=>{const {archive,bybit}=fixtures();const first=replay(1,archive,bybit)[0];bybit[0].response.result.list[239-9][2]="200";bybit[0].response.result.list[239-9][4]="200";assert(replay(1,archive,bybit)[0].dirs.candidate===first.dirs.candidate,"lookahead");});
 for(const [name,mut] of [["missing bar",x=>x.bybit[0].response.result.list.pop()],["wrong ordering",x=>x.bybit[0].response.result.list.reverse()],["bad OHLC",x=>x.bybit[0].response.result.list[0][2]="1"],["HTTP/API failure",x=>x.bybit[0].response.retCode=10001],["wrong category",x=>x.bybit[0].response.result.category="spot"],["missing funding",x=>x.archive.inputs[0].funding.pop()],["duplicate symbol",x=>x.bybit[1].symbol=x.bybit[0].symbol]])test(name,()=>{const x=fixtures();mut(x);reject(()=>replay(1,x.archive,x.bybit));});
 test("zero admissions fail gates",()=>{const a=fixtures(),b=fixtures(2);const g=admission(replay(1,a.archive,a.bybit),replay(2,b.archive,b.bybit));assert(g.every(x=>!x.total&&!x.groups&&!x.eachWindow&&!x.robustCash&&!x.robustBinance),"gate");});
 return checks;
}
const checks=runTests(); console.log(JSON.stringify(checks)); assert.ok(checks.every(x=>x.passed));
