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
export function reconcilePaperFunding(beforeBalance:number,afterBalance:number,
  beforeAccrued:number,afterAccrued:number,expected:number):boolean{
  if(![beforeBalance,afterBalance,beforeAccrued,afterAccrued,expected].every(Number.isFinite)||
    beforeBalance<0||afterBalance<0)return false;
  const balanceDelta=afterBalance-beforeBalance,accruedDelta=afterAccrued-beforeAccrued;
  return Number.isFinite(balanceDelta)&&Number.isFinite(accruedDelta)&&
    Math.abs(balanceDelta-expected)<=1e-7&&Math.abs(accruedDelta-expected)<=1e-7&&
    Math.abs(balanceDelta-accruedDelta)<=1e-7;
}
export function safeFundingSequence(sequence:number,count:number):boolean{
  return Number.isSafeInteger(sequence)&&sequence>=0&&Number.isSafeInteger(count)&&count>=0&&
    count<=99&&sequence<=Number.MAX_SAFE_INTEGER-count;
}
