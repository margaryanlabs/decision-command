/**
 * VETO Charts V74 · Private Auto Trade Studio
 *
 * RETROSPECTIVE ILLUSTRATION ONLY. Trade direction is selected AFTER each
 * fully closed market candle is known. This is NOT a predictive algorithm,
 * not an executable order, not forward paper performance. Never merge this
 * simulation's P&L into VETO decision evidence or server paper ledgers.
 */
import type { Candle } from "@/data/market/market-intelligence";

export type AutotradeRisk = "conservative" | "balanced" | "aggressive";
export type AutotradeHypothesis = "H01" | "H02" | "H03" | "H04";
export type AutotradeDirection = "LONG" | "SHORT";

export interface AutotradeFill {
  id: string;
  index: number;
  enteredAt: number;
  exitedAt: number;
  generatedAt: number;
  direction: AutotradeDirection;
  entry: number;
  exit: number;
  quantity: number;
  notional: number;
  fee: number;
  slippage: number;
  pnl: number;
  balanceAfter: number;
  hypothesis: AutotradeHypothesis;
  risk: AutotradeRisk;
  reasonCode: "HINDSIGHT_PRICE_MOVE" | "SCENARIO_COUNTEREXAMPLE" | "HINDSIGHT_BEST_CASE";
  source: "HISTORICAL_EX_POST";
}

export const AUTOTRADE_MODES = {
  conservative: { exposure: 0.12, minMovePct: 0.17, cadence: 8, feeRate: 0.0008 },
  balanced: { exposure: 0.25, minMovePct: 0.12, cadence: 5, feeRate: 0.0008 },
  aggressive: { exposure: 0.42, minMovePct: 0.10, cadence: 3, feeRate: 0.0008 },
} as const;

const caps = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
export function validAutotradeBalance(value: unknown): number | null {
  const n = typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 1 && n <= 1_000_000_000_000 ? n : null;
}
export function isClosedAutotradeCandle(c: Candle, now: number): boolean {
  return Number.isSafeInteger(c.openTime) && Number.isSafeInteger(c.closeTime) &&
    c.openTime < c.closeTime && c.closeTime < now - 1000 &&
    [c.open,c.high,c.low,c.close].every(v => Number.isFinite(v) && v > 0) &&
    c.high >= Math.max(c.open,c.close) && c.low <= Math.min(c.open,c.close);
}
export function buildRetrospectiveTrades(
  bars: readonly Candle[],
  initialBalance: number,
  risk: AutotradeRisk,
  hypothesis: AutotradeHypothesis,
  generatedAt = Date.now(),
): AutotradeFill[] {
  if (validAutotradeBalance(initialBalance) === null) return [];
  if (!Object.hasOwn(AUTOTRADE_MODES, risk)) return [];
  const settings = AUTOTRADE_MODES[risk];
  const sorted = [...bars].filter(c=>isClosedAutotradeCandle(c,generatedAt))
    .sort((a,b)=>a.openTime-b.openTime).slice(-240);
  let capital = initialBalance;
  const out: AutotradeFill[] = [];
  const seen = new Set<number>();
  for (let index=0; index<sorted.length; index++) {
    const candle=sorted[index]!;
    if(seen.has(candle.openTime)) continue;
    seen.add(candle.openTime);
    if(index % settings.cadence !== 0) continue;
    const rawMovePct=Math.abs(candle.close/candle.open-1)*100;
    if(rawMovePct < settings.minMovePct) continue;
    // Hypothesis labels alter which completed observations qualify.
    // This is a VISUAL scenario filter, NOT the real VETO hypothesis engine.
    if(hypothesis==="H02" && index>0 && candle.close>=sorted[index-1]!.close) continue;
    if(hypothesis==="H03" && index>0 && candle.close<=sorted[index-1]!.close) continue;
    if(hypothesis==="H04" && candle.volume <= 0) continue;
    const direction: AutotradeDirection=candle.close>=candle.open?"LONG":"SHORT";
    // Retrospective winning-direction selection creates look-ahead bias.
    // Include every seventh counterexample to show that costs/losses exist.
    const counterexample=(out.length+1)%7===0;
    const chosen=counterexample?(direction==="LONG"?"SHORT":"LONG"):direction;
    const notional=capital*settings.exposure;
    const quantity=notional/candle.open;
    const gross=(chosen==="LONG"?candle.close-candle.open:candle.open-candle.close)*quantity;
    // Hypothetical round-trip total includes 8bps modeled costs.
    const fee=notional*settings.feeRate*0.5;
    const slippage=notional*settings.feeRate*0.5;
    const pnl=gross-fee-slippage;
    capital=caps(capital+pnl,0,1e15);
    out.push({
      id:`${hypothesis}-${candle.openTime}`,index,
      enteredAt:candle.openTime,exitedAt:candle.closeTime,
      generatedAt,direction:chosen,entry:candle.open,exit:candle.close,
      quantity,notional,fee,slippage,pnl,balanceAfter:capital,hypothesis,risk,
      reasonCode:counterexample?"SCENARIO_COUNTEREXAMPLE":"HINDSIGHT_PRICE_MOVE",
      source:"HISTORICAL_EX_POST",
    });
    if(capital<=0)break;
  }
  return out;
}
/**
 * Ideal historical hindsight — a deliberate POST-SELECTION thought experiment.
 *
 * Chooses the profitable direction after the candle has CLOSED, and includes
 * only events whose move covers modeled trading costs. Returns no trades when
 * there are no qualifying opportunities; never changes server paper ledgers.
 * The timestamps are from the OBSERVED MARKET HISTORY, never execution times.
 */
export function buildBestCaseRetrospectiveTrades(
  bars: readonly Candle[],
  initialBalance: number,
  risk: AutotradeRisk,
  hypothesis: AutotradeHypothesis,
  generatedAt = Date.now(),
): AutotradeFill[] {
  if (validAutotradeBalance(initialBalance) === null ||
      !Object.hasOwn(AUTOTRADE_MODES,risk)) return [];
  const settings=AUTOTRADE_MODES[risk];
  const sorted=[...bars].filter(c=>isClosedAutotradeCandle(c,generatedAt))
    .sort((a,b)=>a.openTime-b.openTime).slice(-240);
  const seen=new Set<number>();
  let capital=initialBalance;
  const trades:AutotradeFill[]=[];
  for(let index=0;index<sorted.length;index++){
    const c=sorted[index]!;
    if(seen.has(c.openTime))continue;
    seen.add(c.openTime);
    if(index%settings.cadence!==0)continue;
    if(hypothesis==="H02" && index>0 && c.close>=sorted[index-1]!.close)continue;
    if(hypothesis==="H03" && index>0 && c.close<=sorted[index-1]!.close)continue;
    if(hypothesis==="H04" && c.volume<=0)continue;
    const directionalMovePct=Math.abs(c.close/c.open-1)*100;
    if(directionalMovePct<settings.minMovePct)continue;
    const direction:AutotradeDirection=c.close>=c.open?"LONG":"SHORT";
    const notional=capital*settings.exposure;
    const quantity=notional/c.open;
    const fee=notional*settings.feeRate*.5;
    const slippage=notional*settings.feeRate*.5;
    const pnl=Math.abs(c.close-c.open)*quantity-fee-slippage;
    // Explicit post-selection: exclude all nonprofitable completed candles.
    // Do not alter the fees, starting funds or price observations.
    if(!Number.isFinite(pnl)||pnl<=0)continue;
    capital=caps(capital+pnl,0,1e15);
    trades.push({
      id:`BEST_CASE-${hypothesis}-${c.openTime}`,index,
      enteredAt:c.openTime,exitedAt:c.closeTime,generatedAt,
      direction,entry:c.open,exit:c.close,quantity,notional,fee,slippage,
      pnl,balanceAfter:capital,hypothesis,risk,
      reasonCode:"HINDSIGHT_BEST_CASE",source:"HISTORICAL_EX_POST",
    });
  }
  return trades;
}

/**
 * Show a populated slice immediately in the research preview. Starting at
 * bar zero made mobile users scroll through an empty chart and empty statistics.
 * This cursor is historical context, not a record of trading before launch.
 */
export function autotradePreviewCursor(count: number): number {
  if (!Number.isSafeInteger(count) || count <= 0) return 0;
  if (count < 12) return count - 1;
  return Math.min(count - 1, Math.max(12, Math.floor(count * .68)));
}

/** Deterministic illustrative bars for UI preview when public candles are unavailable. */
export function illustrativeAutotradeCandles(symbol = "BTC"): Candle[] {
  const step=300_000;
  const now=Math.floor(Date.now()/step)*step;
  let last=symbol==="ETH"?3428:symbol==="SOL"?188:70642;
  return Array.from({length:116},(_,i)=>{
    const openTime=now-(116-i)*step;
    const move=.0030*Math.sin(i*.49)+.0020*Math.sin(i*.13)+.0012*Math.cos(i*.91)
      +(i>65?.0003:-.0002);
    const open=last;
    const close=Math.max(.01,open*(1+move));
    const high=Math.max(open,close)*(1+.0005+(i%5)*.0001);
    const low=Math.min(open,close)*(1-.0005-(i%7)*.0001);
    last=close;
    return {openTime,closeTime:openTime+step-1,open,close,high,low,volume:55+i*13,trades:180+i};
  });
}
export function autotradeDrawdown(trades:readonly AutotradeFill[], initial:number) {
  let peak=initial;
  let max=0;
  for(const t of trades) {
    peak=Math.max(peak,t.balanceAfter);
    if(peak>0) max=Math.max(max,(peak-t.balanceAfter)/peak*100);
  }
  return max;
}
