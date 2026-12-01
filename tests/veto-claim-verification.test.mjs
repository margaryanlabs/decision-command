import test from "node:test";
import assert from "node:assert/strict";
import {verifyFinancialClaim} from "../src/domain/veto-claim-verification.ts";
const end=Date.parse("2026-12-01T12:00:00Z"),cutoffMs=end+60000,availableMs=end+1000,receiptId="a".repeat(64),instrumentId="spot:binance_us:BTCUSDT";
const ctx={version:"financial-context-v1",cutoffMs,authorizesTrade:false,dataState:"OBSERVED",instrument:{id:instrumentId,kind:"crypto_spot",symbol:"BTC",currency:"USDT",venue:"Binance.US Spot"},observation:{instrumentId,source:"binance_us_spot_klines",evidenceId:receiptId,observedMs:end,availableMs,interval:"1h",observationKind:"CLOSED_BAR"}};
const crypto={version:"crypto-research-v1",state:"OBSERVED",instrumentId,receiptId,cutoffMs,authorizesTrade:false,snapshot:{close:100,return1h:1,return24h:-2,observedMs:end}};
const claim={instrumentId,cutoffMs,metric:"CRYPTO_CLOSE",unit:"USDT",period:{kind:"CLOSED_BAR",endMs:end,hours:1},operator:"EQ",value:100};
test("exact structured price and return assertions supported or contradicted",()=>{
 const r=verifyFinancialClaim(claim,ctx,{crypto});assert.equal(r.status,"SUPPORTED");assert.equal(r.observedValue,100);assert.equal(r.receiptId,receiptId);assert.equal(r.absoluteTolerance,0);
 assert.equal(verifyFinancialClaim({...claim,value:100.01},ctx,{crypto}).status,"CONTRADICTED");
 assert.equal(verifyFinancialClaim({...claim,operator:"GT",value:99},ctx,{crypto}).status,"SUPPORTED");
 assert.equal(verifyFinancialClaim({...claim,metric:"CRYPTO_RETURN_24H",unit:"PERCENT",period:{...claim.period,hours:24},operator:"LT",value:0},ctx,{crypto}).status,"SUPPORTED");
 assert.equal(r.authorizesTrade,false);
});
test("scope, cutoff, quote and period mismatches are not contradictions",()=>{
 for(const c of [{...claim,unit:"USD"},{...claim,instrumentId:"other"},{...claim,period:{...claim.period,endMs:end-3600000}},{...claim,cutoffMs:cutoffMs+1},{...claim,metric:"PRICE_PREDICTION"},{...claim,value:NaN}]){
  const r=verifyFinancialClaim(c,ctx,{crypto});assert.equal(r.status,"UNVERIFIABLE");assert.equal(r.observedValue,null);
 }
 for(const c of [{...ctx,dataState:"STALE"},{...ctx,observation:{...ctx.observation,availableMs:cutoffMs+1}}])
  assert.equal(verifyFinancialClaim(claim,c,{crypto}).status,"UNVERIFIABLE");
 assert.equal(verifyFinancialClaim(claim,ctx,{crypto:{...crypto,receiptId:"b".repeat(64)}}).reason,"EVIDENCE_MISMATCH");
});
const equityId="equity:XNAS:NVDA",eqCtx={...ctx,instrument:{id:equityId,kind:"equity",symbol:"NVDA",currency:"USD"},observation:{...ctx.observation,instrumentId:equityId,source:"SEC_EDGAR",observationKind:"FILING",interval:null}};
const row={start:"2025-01-01",end:"2025-12-31",filed:"2026-02-20",accession:"0001045810-26-000001",values:{revenue:120,netIncome:0,dilutedEps:null}};
const equity={version:"equity-research-v1",state:"OBSERVED",instrumentId:equityId,receiptId,cutoffMs,authorizesTrade:false,annual:[row],quarters:[]};
const eqClaim={instrumentId:equityId,cutoffMs,metric:"SEC_REVENUE",unit:"USD",period:{kind:"FILING",frequency:"ANNUAL",start:row.start,end:row.end,accession:row.accession},operator:"EQ",value:120};
test("SEC claim binds exact filing accession and fiscal period; zero is not missing",()=>{
 assert.equal(verifyFinancialClaim(eqClaim,eqCtx,{equity}).status,"SUPPORTED");
 assert.equal(verifyFinancialClaim({...eqClaim,metric:"SEC_NET_INCOME",value:0},eqCtx,{equity}).status,"SUPPORTED");
 assert.equal(verifyFinancialClaim({...eqClaim,metric:"SEC_DILUTED_EPS",unit:"USD_PER_SHARE",value:0},eqCtx,{equity}).reason,"MISSING_VALUE");
 assert.equal(verifyFinancialClaim({...eqClaim,period:{...eqClaim.period,frequency:"QUARTER"}},eqCtx,{equity}).reason,"PERIOD_MISMATCH");
 assert.equal(verifyFinancialClaim(eqClaim,eqCtx,{equity:{...equity,annual:[row,row]}}).reason,"PERIOD_MISMATCH");
 assert.equal(verifyFinancialClaim(eqClaim,eqCtx,{equity:{...equity,annual:[{...row,filed:"2026-12-01"}]}}).reason,"PERIOD_MISMATCH");
});
