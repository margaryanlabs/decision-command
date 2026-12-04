/**
 * VETO Academy Professional Casebook — illustrative, deterministic arithmetic.
 *
 * DO NOT import trade execution, wallets, exchange keys, or real quote services
 * into this module. None of these models estimates actual executable prices.
 * All figures are pedagogical and intentionally omit path-dependent mechanics.
 */
function finiteInRange(value: number, min: number, max: number, label: string): number {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(label + " must be finite in [" + min + ", " + max + "]");
  }
  return value;
}

export type PriceLevel = Readonly<{price: number; size: number}>;
export const TOY_ASKS: readonly PriceLevel[] = Object.freeze([
  Object.freeze({price:100.10,size:2}),
  Object.freeze({price:100.20,size:3}),
  Object.freeze({price:100.50,size:5}),
]);

export type BookSweep = {
  requested:number; filled:number; unfilled:number; fillNotional:number;
  averagePrice:number|null; bestAsk:number; slippageBps:number|null;
  takerFee:number; grossCostWithFee:number; complete:boolean;
  fills: {price:number; size:number}[];
};

export function simulateToyBookSweep(quantity: number, feeBpsPerSide: number,
  asks: readonly PriceLevel[] = TOY_ASKS): BookSweep {
  finiteInRange(quantity,0.01,1000,"quantity");
  finiteInRange(feeBpsPerSide,0,100,"taker fee bps");
  if(asks.length===0)throw new RangeError("empty book");
  for(let i=0;i<asks.length;i++){
    const level=asks[i]!;
    finiteInRange(level.price,0.00000001,1e12,"price");
    finiteInRange(level.size,0.00000001,1e12,"size");
    if(i&&level.price<asks[i-1]!.price)throw new RangeError("asks not sorted");
  }
  let remaining=quantity;
  const fills:{price:number;size:number}[]=[];
  let fillNotional=0;
  for(const level of asks) {
    if(remaining<=1e-10)break;
    const taken=Math.min(level.size,remaining);
    remaining=Math.max(0,remaining-taken);
    fillNotional+=taken*level.price;
    fills.push({price:level.price,size:taken});
  }
  const filled=quantity-remaining;
  const averagePrice=filled>0?fillNotional/filled:null;
  const bestAsk=asks[0]!.price;
  const takerFee=fillNotional*feeBpsPerSide/10000;
  return {
    requested:quantity,filled,unfilled:remaining,fillNotional,
    averagePrice,bestAsk,
    slippageBps:averagePrice===null?null:(averagePrice/bestAsk-1)*10000,
    takerFee,grossCostWithFee:fillNotional+takerFee,
    complete:remaining<=1e-10,fills,
  };
}

/** Assumes a linear long held to illustrative exit, without liquidation. */
export function stressToyPerpetual(
  margin:number, leverage:number, adverseMovePercent:number,
  feeBpsEachSide:number, fundingBpsLongPays:number
) {
  finiteInRange(margin,1,1_000_000,"margin");
  finiteInRange(leverage,1,50,"leverage");
  finiteInRange(adverseMovePercent,0,100,"adverse move percent");
  finiteInRange(feeBpsEachSide,0,100,"fee bps per side");
  finiteInRange(fundingBpsLongPays,-100,100,"signed funding bps");
  const notional=margin*leverage;
  const marketPnl=-notional*adverseMovePercent/100;
  const roundTripFees=notional*2*feeBpsEachSide/10000;
  const fundingCashFlow=-notional*fundingBpsLongPays/10000;
  const hypotheticalResidual=margin+marketPnl-roundTripFees+fundingCashFlow;
  return {
    margin,notional,marketPnl,roundTripFees,fundingCashFlow,
    hypotheticalResidual,
    // Never infer a venue liquidation level from an incomplete example.
    liquidationPrice:null as null,
    assumptions:"NO_LIQUIDATION_SIMULATED" as const,
  };
}

/**
 * Simple first-order return arithmetic at fixed reference notional.
 * Not a compounded backtest or trade-reconstruction engine; benchmark assumed
 * supplied independently for a matched period at the same reference base.
 */
export function auditToyTurnover(
  grossReturnPercent:number,benchmarkReturnPercent:number,
  roundTrips:number,feeBpsEachSide:number
) {
  finiteInRange(grossReturnPercent,-100,1000,"gross percent");
  finiteInRange(benchmarkReturnPercent,-100,1000,"benchmark percent");
  finiteInRange(roundTrips,0,1000,"round trips");
  if(!Number.isInteger(roundTrips))throw new RangeError("round trips must be integer");
  finiteInRange(feeBpsEachSide,0,100,"fee bps per side");
  const simplifiedCostPercentPoints=roundTrips*feeBpsEachSide*2/100;
  const approximateNetReturnPercent=grossReturnPercent-simplifiedCostPercentPoints;
  return {
    grossReturnPercent,benchmarkReturnPercent,roundTrips,feeBpsEachSide,
    simplifiedCostPercentPoints,approximateNetReturnPercent,
    comparisonDeltaPoints:approximateNetReturnPercent-benchmarkReturnPercent,
    status:"NOT_STATISTICALLY_VALIDATED" as const,
  };
}

export type ProfessionalCaseId = "execution" | "perpetual" | "research";
export type ProfessionalLocale = "ru" | "en" | "hy";
export function createProfessionalMemo(caseId:ProfessionalCaseId,locale:ProfessionalLocale,numbers:readonly number[],notes:string):string{
  if(!["execution","perpetual","research"].includes(caseId))throw new RangeError("unknown case");
  if(!["ru","en","hy"].includes(locale))throw new RangeError("unknown locale");
  if(numbers.length>8||numbers.some(x=>!Number.isFinite(x)))throw new RangeError("invalid memo parameters");
  const safeNotes=notes.slice(0,1600).replace(/[\u0000-\u001f]/g," ").trim();
  let result: Record<string,number|string|null>;
  if(caseId==="execution"){
    if(numbers.length!==2)throw new RangeError("execution requires exactly two inputs");
    const book=simulateToyBookSweep(numbers[0]!,numbers[1]!);
    result={requested:book.requested,filled:book.filled,unfilled:book.unfilled,
      notional:book.fillNotional,vwap:book.averagePrice,
      slippage_bps:book.slippageBps,fee:book.takerFee,complete:String(book.complete)};
  } else if(caseId==="perpetual"){
    if(numbers.length!==5)throw new RangeError("perpetual requires exactly five inputs");
    const p=stressToyPerpetual(numbers[0]!,numbers[1]!,numbers[2]!,numbers[3]!,numbers[4]!);
    result={notional:p.notional,market_pnl:p.marketPnl,round_trip_fees:p.roundTripFees,
      funding_cash_flow:p.fundingCashFlow,assumed_no_liquidation_residual:p.hypotheticalResidual,
      liquidation_price:p.liquidationPrice};
  }else{
    if(numbers.length!==4)throw new RangeError("research requires exactly four inputs");
    const a=auditToyTurnover(numbers[0]!,numbers[1]!,numbers[2]!,numbers[3]!);
    result={simple_cost_percentage_points:a.simplifiedCostPercentPoints,
      approximate_net_return_percent:a.approximateNetReturnPercent,
      difference_vs_hypothetical_benchmark_points:a.comparisonDeltaPoints,
      status:a.status};
  }
  const outcome=Object.entries(result).map(([name,value])=>"- "+name+": "+String(value));
  const header=[
    "# VETO ACADEMY — PROFESSIONAL CASEBOOK / EDUCATIONAL MEMO",
    "",
    "- Case: "+caseId,
    "- Language: "+locale,
    "- Source: SYNTHETIC EDUCATIONAL SCENARIO",
    "- Trust: LOCAL UNVERIFIED",
    "- Result: NOT AN EXECUTABLE QUOTE OR VALIDATED ALPHA",
    "- Parameters: "+numbers.join(", "),
    "",
    "## Recomputed synthetic model output",
    "",
    ...outcome,
    "",
    "## Student observations",
    "",
    safeNotes||"(none provided)",
    "",
    "## Evidence limits",
    "",
    "No exchange-verified price, matching engine, funding history, model significance test, individualized suitability or execution authority is supplied.",
    "",
    "This memo is exported only by an explicit browser action and is not sent to the server.",
    ""
  ];
  return header.join("\n");
}
