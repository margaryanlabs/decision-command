import assert from "node:assert/strict";
import {isolatedReplay} from "./isolated-replay.mjs";
const S=Date.UTC(2026,11,3),H=3600000,D=86400000,M=60000;
const bar=openTime=>({openTime,open:100,high:101,low:99,close:100,volume:1});
const input={classification:"HYPOTHETICAL_RESEARCH_INPUT",scope:"BINANCE_USDM:BTCUSDT",actualBook:false,sourceAuthenticated:false,daily:Array.from({length:208},(_,i)=>bar(S-205*D+i*D)),four:Array.from({length:90},(_,i)=>bar(S-75*4*H+i*4*H)),minutes:Array.from({length:3570},(_,i)=>bar(S+i*M)),funding:Array.from({length:9},(_,i)=>({symbol:"BTCUSDT",fundingTime:S-8*H+i*8*H,fundingRate:"0.0001",markPrice:"100"})),rows:[],crisisInput:{scope:"BINANCE_USDM:BTCUSDT",samples:[],funding:[]}};
for(const mode of ["original","adaptive"]){
 const strict=isolatedReplay(input,mode,null);
 assert.equal(strict.status,"RESEARCH_RESULT");
 assert.equal(strict.result.equity,10000);
 assert.equal(strict.result.fills.length,0);
 assert.equal(strict.result.counts.BOOK_INSUFFICIENT_OR_STALE,3570);
 const proxy=isolatedReplay(input,mode,2);
 assert.equal(proxy.status,"RESEARCH_RESULT");
 assert.equal(proxy.result.equity,10000);
 assert.equal(proxy.result.fills.length,0);
 assert.equal(proxy.result.counts.REGIME_UNCERTAIN,3570);
 assert.equal(proxy.paperAuthorized,false);
 assert.equal(proxy.liveAuthorized,false);
 if(mode==="adaptive"){assert.equal(proxy.result.adaptiveCounts.WAIT,60);assert.equal(proxy.result.alternatives,0);}
}
assert.equal(isolatedReplay({...input,actualBook:true},"original",null).reason,"SOURCE_CLASSIFICATION_VETO");
assert.equal(isolatedReplay(input,"original",12).reason,"REPLAY_POLICY_VETO");
assert.equal(isolatedReplay({...input,rows:null},"adaptive",2).reason,"REPLAY_FAILED");
