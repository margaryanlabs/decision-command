// Pure Paper input boundary; no source attestation or trading authority.
export function validPaperSide(value:unknown):value is 'LONG'|'SHORT'{
  return value==='LONG'||value==='SHORT';
}
export function positivePaperClock(value:unknown):value is number{
  return typeof value==='number'&&Number.isSafeInteger(value)&&value>0;
}
export function checkedFundingAmounts(balance:number,priorFunding:number,cashflow:number){
  if(![balance,priorFunding,cashflow].every(Number.isFinite)||balance<0)return null;
  const balanceUsd=balance+cashflow,fundingUsd=priorFunding+cashflow;
  if(!Number.isFinite(balanceUsd)||!Number.isFinite(fundingUsd)||balanceUsd<0)return null;
  return {balanceUsd,fundingUsd};
}
