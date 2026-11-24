import {discountedCashFlow,type DcfAssumptions} from "./veto-invest-dcf.ts";
/** Three explicit hypothetical DCF paths. No implied probabilities or market price. */
export type ScenarioRates=Pick<DcfAssumptions,"growth"|"discount"|"terminalGrowth">;
export function dcfScenarios(base:DcfAssumptions,bear:ScenarioRates,bull:ScenarioRates){
  const rows=([
    {id:"bear",rates:bear},{id:"base",rates:{growth:base.growth,discount:base.discount,terminalGrowth:base.terminalGrowth}},{id:"bull",rates:bull},
  ] as const).map(({id,rates})=>{
    const value=discountedCashFlow({...base,growth:rates.growth,discount:rates.discount,terminalGrowth:rates.terminalGrowth});
    if(!value||!Number.isFinite(value.enterpriseValue)||value.enterpriseValue<=0)return {id,rates,value:null,terminalShare:null};
    return {id,rates,value,terminalShare:value.presentValueOfTerminal/value.enterpriseValue};
  });
  const downside=rows[0]?.value,central=rows[1]?.value,upside=rows[2]?.value;
  if(!downside||!central||!upside)return {rows,status:"INCOMPLETE" as const,range:null};
  if(downside.enterpriseValue>central.enterpriseValue||central.enterpriseValue>upside.enterpriseValue)return {rows,status:"UNORDERED" as const,range:null};
  return {rows,status:"READY" as const,range:{low:downside.enterpriseValue,high:upside.enterpriseValue,base:central.enterpriseValue}};
}
