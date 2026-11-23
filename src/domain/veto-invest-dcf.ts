export interface DcfAssumptions {
  baseFcff: number;
  growth: number;
  discount: number;
  terminalGrowth: number;
  years: number;
  netDebt: number;
}

export interface DcfValuation {
  presentValueOfCashFlows: number;
  presentValueOfTerminal: number;
  enterpriseValue: number;
  equityValue: number;
}

function admissible(a: DcfAssumptions): boolean {
  return Object.values(a).every(Number.isFinite)
    && a.baseFcff > 0
    && a.growth >= -0.9 && a.growth <= 1.5
    && a.discount > 0 && a.discount <= 1
    && a.terminalGrowth > -1 && a.terminalGrowth < a.discount
    && Number.isInteger(a.years) && a.years >= 3 && a.years <= 10;
}

export function discountedCashFlow(a: DcfAssumptions): DcfValuation | null {
  if (!admissible(a)) return null;
  let cashFlow = a.baseFcff;
  let presentValueOfCashFlows = 0;
  for (let year = 1; year <= a.years; year++) {
    cashFlow *= 1 + a.growth;
    presentValueOfCashFlows += cashFlow / (1 + a.discount) ** year;
  }
  const terminal = cashFlow * (1 + a.terminalGrowth) / (a.discount - a.terminalGrowth);
  const presentValueOfTerminal = terminal / (1 + a.discount) ** a.years;
  const enterpriseValue = presentValueOfCashFlows + presentValueOfTerminal;
  const equityValue = enterpriseValue - a.netDebt;
  return Number.isFinite(equityValue)
    ? { presentValueOfCashFlows, presentValueOfTerminal, enterpriseValue, equityValue }
    : null;
}

/** Solve for the constant forecast FCFF growth under the same discount and terminal assumptions. */
export function reverseDcfGrowth(a: DcfAssumptions, targetEnterpriseValue: number): number | null {
  if (!admissible({ ...a, growth: 0 }) || !Number.isFinite(targetEnterpriseValue) || targetEnterpriseValue <= 0) return null;
  let low = -0.9;
  let high = 1.5;
  const lowValue = discountedCashFlow({ ...a, growth: low })?.enterpriseValue;
  const highValue = discountedCashFlow({ ...a, growth: high })?.enterpriseValue;
  if (lowValue === undefined || highValue === undefined
    || targetEnterpriseValue < lowValue || targetEnterpriseValue > highValue) return null;
  for (let i = 0; i < 54; i++) {
    const mid = (low + high) / 2;
    const value = discountedCashFlow({ ...a, growth: mid })!.enterpriseValue;
    if (value < targetEnterpriseValue) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}
