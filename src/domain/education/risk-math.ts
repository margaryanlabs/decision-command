/**
 * Educational-only deterministic arithmetic.
 * Illustrative linear notional and friction model, NOT a liquidation engine or trading forecast.
 */
export type RiskLabInput = {
  capital:number;
  incomeTarget:number;
  leverage:number;
  adverseMovePct:number;
  feeBpsPerSide:number;
  winRatePct:number;
  averageWin:number;
  averageLoss:number;
};

const safe = (n:number, min:number,max:number) => Number.isFinite(n)?Math.min(max,Math.max(min,n)):min;

export function calculateRiskLab(raw:RiskLabInput) {
  const capital=safe(raw.capital,1,1_000_000_000);
  const incomeTarget=safe(raw.incomeTarget,0,1_000_000_000);
  const leverage=safe(raw.leverage,1,100);
  const adverseMovePct=safe(raw.adverseMovePct,0,100);
  const feeBpsPerSide=safe(raw.feeBpsPerSide,0,500);
  const winRatePct=safe(raw.winRatePct,0,100);
  const averageWin=safe(raw.averageWin,0,1_000_000);
  const averageLoss=safe(raw.averageLoss,0,1_000_000);
  const notional=capital*leverage;
  const requiredMonthlyReturnPct=100*incomeTarget/capital;
  const grossLoss=notional*adverseMovePct/100;
  const roundTripFees=notional*2*feeBpsPerSide/10000;
  const totalLoss=grossLoss+roundTripFees;
  const illustrativeEquityAfter=capital-totalLoss;
  const expectancy=winRatePct/100*averageWin-(1-winRatePct/100)*averageLoss-roundTripFees;
  const breakEvenWinRatePct=averageWin+averageLoss>0?Math.min(100,100*(averageLoss+roundTripFees)/(averageWin+averageLoss)):null;
  return { capital,incomeTarget,leverage,adverseMovePct,feeBpsPerSide,winRatePct,averageWin,averageLoss,
    notional,requiredMonthlyReturnPct,grossLoss,roundTripFees,totalLoss,illustrativeEquityAfter,
    lossAsPercentOfMargin:totalLoss/capital*100,expectancy,breakEvenWinRatePct };
}
