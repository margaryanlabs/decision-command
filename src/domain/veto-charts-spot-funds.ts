/**
 * Conservative SPOT balance guard. No cross margin borrowing, no leverage.
 * Exact BigInt notional arithmetic with 2% buy-side fee/slippage reserve.
 * A balance snapshot is valid for only two seconds prior to submission.
 */
export type SpotAvailableFunds={
 symbol:string; freeBase:string; freeUsdt:string; observedAt:number;
 venue:"binance"|"bybit"|"okx"; mode:"testnet"|"live";
};
export type SpotFundsCheck={ok:true}|{ok:false;code:string};
const DEC=/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/;
// Malformed external wallet fields must never allocate arbitrarily large
// BigInt values. Keep limits aligned with venue-rule decimal admission.
const boundedMoneyDecimal=(value:unknown):value is string=>
 typeof value==="string"&&value.length>0&&value.length<=50&&
 DEC.test(value)&&value.replace(".","").replace(/^0+/,"").length<=32;
const scale=(x:string)=>x.split(".")[1]?.length??0;
const qtyUnits=(x:string,n:number)=>{const [a,b=""]=x.split(".");return BigInt(a+b.padEnd(n,"0"));};
function aboveOrEqual(left:string,right:string):boolean{
 const n=Math.max(scale(left),scale(right));
 return qtyUnits(left,n)>=qtyUnits(right,n);
}
export function assessSpotAvailableFunds(
 intent:{venue:string;mode:string;symbol:string;side:string;quantity:string;limitPrice:string},
 funds:SpotAvailableFunds,now:number,
):SpotFundsCheck{
 if(intent.venue!==funds.venue||intent.mode!==funds.mode||intent.symbol!==funds.symbol)
  return {ok:false,code:"ACCOUNT_MARKET_MISMATCH"};
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(funds.observedAt)||
    funds.observedAt>now||now-funds.observedAt>2000)
  return {ok:false,code:"ACCOUNT_BALANCE_STALE"};
 const {freeBase,freeUsdt}=funds;
 if(![freeBase,freeUsdt,intent.quantity,intent.limitPrice].every(boundedMoneyDecimal))
  return {ok:false,code:"ACCOUNT_BALANCE_UNAVAILABLE"};
 if(intent.side==="SELL")
  return aboveOrEqual(freeBase,intent.quantity)?{ok:true}:
   {ok:false,code:"INSUFFICIENT_BASE_BALANCE"};
 if(intent.side!=="BUY")return {ok:false,code:"SIDE_NOT_ALLOWED"};
 const qScale=scale(intent.quantity),pScale=scale(intent.limitPrice),fScale=scale(freeUsdt);
 const required=qtyUnits(intent.quantity,qScale)*qtyUnits(intent.limitPrice,pScale)*102n;
 const available=qtyUnits(freeUsdt,fScale)*100n*10n**BigInt(qScale+pScale);
 if(required*10n**BigInt(fScale)<=available)
  return {ok:true};
 return {ok:false,code:"INSUFFICIENT_USDT_BALANCE"};
}
