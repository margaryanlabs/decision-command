/**
 * Deterministic educational model for a fixed-rate plain-vanilla bond.
 * Coupons are semiannual (m=2). Yield is a flat nominal annual YTM compounded
 * semiannually, with no default, accrued interest, tax, settlement, embedded
 * options, financing, inflation, reinvestment, or trading fees.
 *
 * This is a toy valuation calculator, NOT a bond trading pricer or market feed.
 */
export type BondInput={
  face:number;
  years:number;
  couponPct:number;
  yieldPct:number;
  shockBasisPoints:number;
};

const bounded=(value:number,min:number,max:number)=> Number.isFinite(value)?Math.max(min,Math.min(max,value)):min;

export function valueFixedBond(input:BondInput){
  const face=bounded(input.face,100,1000000);
  const years=Math.round(bounded(input.years,1,30));
  const couponPct=bounded(input.couponPct,0,25);
  const yieldPct=bounded(input.yieldPct,0,30);
  const shockBasisPoints=bounded(input.shockBasisPoints,-500,500);
  const m=2, periods=years*m;
  const coupon=face*(couponPct/100)/m;

  const flows=Array.from({length:periods},(_,idx)=>({
    period:idx+1,
    year:(idx+1)/m,
    cashflow:coupon+(idx+1===periods?face:0),
  }));

  function priceAt(y:number){
    const half=1+y/(100*m);
    return flows.reduce((acc,flow)=>acc+flow.cashflow/Math.pow(half,flow.period),0);
  }
  const shockedYieldPct=Math.max(0,yieldPct+shockBasisPoints/100);
  const price=priceAt(yieldPct);
  const shockedPrice=priceAt(shockedYieldPct);
  const actualShockDecimal=(shockedYieldPct-yieldPct)/100;
  const half=1+yieldPct/(100*m);
  const macaulayYears=flows.reduce((sum,f)=>sum+f.year*f.cashflow/Math.pow(half,f.period),0)/price;
  const modifiedYears=macaulayYears/half;
  const convexity=flows.reduce((sum,f)=>sum+f.cashflow*f.period*(f.period+1)/(
    m*m*Math.pow(half,f.period+2)),0)/price;
  const approxPct=(-modifiedYears*actualShockDecimal+0.5*convexity*actualShockDecimal*actualShockDecimal)*100;
  const priceChangePct=(shockedPrice/price-1)*100;
  const priceChange=shockedPrice-price;
  return {
    face,years,couponPct,yieldPct,shockBasisPoints,shockedYieldPct,
    periods,couponPerHalfYear:coupon,price,shockedPrice,priceChangePct,priceChange,
    macaulayYears,modifiedYears,convexity,approxPct,
    approximationErrorPct:approxPct-priceChangePct,
  };
}
