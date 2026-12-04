/**
 * VETO Academy: local-only educational arithmetic, no wallet signing or blockchain RPC.
 * Satoshis are integer amounts. This intentionally does not estimate byte size,
 * choose coins, set exchange-specific fees, or account for dust and policy rules.
 */
const bounded=(x:number,min:number,max:number)=>Number.isFinite(x)?Math.min(max,Math.max(min,x)):min;
export type BitcoinExample={inputA:number;inputB:number;receiver:number;fee:number};
export function bitcoinUtxoExample(input:BitcoinExample){
  const inputA=Math.round(bounded(input.inputA,0,100_000_000_000));
  const inputB=Math.round(bounded(input.inputB,0,100_000_000_000));
  const receiver=Math.round(bounded(input.receiver,0,100_000_000_000));
  const fee=Math.round(bounded(input.fee,0,100_000_000_000));
  const inputTotal=inputA+inputB;
  const change=inputTotal-receiver-fee;
  const valid=change>=0&&inputTotal>0&&receiver>0;
  return {inputA,inputB,inputTotal,receiver,fee,valid,change:valid?change:null,shortfall:valid?0:Math.max(0,-change)};
}
export type GasExample={gasUsed:number;baseFeeGwei:number;tipGwei:number};
export function ethereumGasExample(input:GasExample){
  const gasUsed=Math.round(bounded(input.gasUsed,0,30_000_000));
  const baseFeeGwei=bounded(input.baseFeeGwei,0,100_000);
  const tipGwei=bounded(input.tipGwei,0,100_000);
  const totalEth=gasUsed*(baseFeeGwei+tipGwei)*1e-9;
  const baseBurnedEth=gasUsed*baseFeeGwei*1e-9;
  const priorityEth=gasUsed*tipGwei*1e-9;
  return {gasUsed,baseFeeGwei,tipGwei,totalEth,baseBurnedEth,priorityEth};
}
export type TokenExample={circulating:number;totalSupply:number;price:number};
export function tokenValuationExample(input:TokenExample){
  const circulating=Math.round(bounded(input.circulating,0,100_000_000_000));
  // "fully diluted supply" here means scenario assumption, not official supply forecast.
  const totalSupply=Math.round(bounded(input.totalSupply,circulating,100_000_000_000));
  const price=bounded(input.price,0,1_000_000);
  return {circulating,totalSupply,price,marketCap:circulating*price,
    illustrativeFdv:totalSupply*price,locked:totalSupply-circulating,
    circulatingSharePct:totalSupply>0?circulating/totalSupply*100:0};
}
