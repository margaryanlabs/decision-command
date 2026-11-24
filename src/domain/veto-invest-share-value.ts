/** USD scenario values in millions; share count in millions. Inputs are explicit assumptions. */
const positive=(n:number)=>Number.isFinite(n)&&n>0;
const safe=(n:number)=>Number.isFinite(n)?n:null;
export function shareValuation(enterpriseValueMillions:number|null,netDebtMillions:number|null,sharesMillions:number,referencePrice:number){
  if(enterpriseValueMillions===null||!positive(enterpriseValueMillions)||netDebtMillions===null||!Number.isFinite(netDebtMillions)||!positive(sharesMillions))return null;
  const equity=enterpriseValueMillions-netDebtMillions;
  if(!positive(equity))return null;
  const perShare=equity/sharesMillions;
  if(!positive(perShare))return null;
  return {perShare,relativeToReference:positive(referencePrice)?safe(perShare/referencePrice-1):null};
}
export type AnnualMultipleFacts={revenue:number|null;netIncome:number|null;operatingCashFlow:number|null;capex:number|null};
/** Simplified EV = market cap + user-supplied net debt; no automatic market-data claim. */
export function annualMultiples(price:number,sharesMillions:number,netDebtMillions:number|null,facts:AnnualMultipleFacts|null){
  if(!positive(price)||!positive(sharesMillions))return null;
  const marketCap=price*sharesMillions*1e6;
  if(!positive(marketCap))return null;
  const ev=netDebtMillions!==null&&Number.isFinite(netDebtMillions)?safe(marketCap+netDebtMillions*1e6):null;
  const ratio=(numerator:number|null,denominator:number|null)=>numerator!==null&&positive(numerator)&&denominator!==null&&positive(denominator)?safe(numerator/denominator):null;
  const ocf=facts?.operatingCashFlow,capex=facts?.capex;
  const fcf=typeof ocf==='number'&&Number.isFinite(ocf)&&typeof capex==='number'&&Number.isFinite(capex)&&capex>=0?safe(ocf-capex):null;
  return {marketCap,enterpriseValue:ev!==null&&positive(ev)?ev:null,priceEarnings:ratio(marketCap,facts?.netIncome??null),priceSales:ratio(marketCap,facts?.revenue??null),priceFcf:ratio(marketCap,fcf),evSales:ratio(ev,facts?.revenue??null)};
}
