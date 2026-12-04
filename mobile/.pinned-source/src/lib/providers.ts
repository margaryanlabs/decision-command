/**
 * Moneyset data abstraction layer.
 *
 * UI never imports demo data directly — it goes through these providers so the
 * demo implementations can later be swapped for real market-data, execution,
 * portfolio, risk, behavior and AI services without touching components.
 */
import {
  ALERTS,
  BEHAVIOR,
  CONNECTIONS,
  MARKETS,
  MARKET_REGIME,
  OPEN_ORDERS,
  PORTFOLIO,
  RISK,
  RULES,
  TODAY,
  TRADES,
} from "@/lib/data/demo";
import type {
  Alert,
  BehaviorState,
  ExchangeConnection,
  Market,
  Order,
  Portfolio,
  RiskState,
  TodayState,
  Trade,
  TradingRule,
} from "@/types";

export const DATA_SOURCE = "demo" as const;

export interface MarketDataProvider {
  listMarkets(): Market[];
  getMarket(symbol: string): Market | undefined;
  regime(): string;
}

export interface PortfolioProvider {
  getPortfolio(): Portfolio;
}

export interface ExecutionProvider {
  openOrders(): Order[];
  tradeHistory(): Trade[];
  getTrade(id: string): Trade | undefined;
}

export interface RiskEngine {
  state(): RiskState;
  today(): TodayState;
  preTradeCheck(input: PreTradeInput): PreTradeResult;
}

export interface BehaviorEngine {
  state(): BehaviorState;
}

export interface AIProvider {
  ask(question: string): { answer: string; sources: string[] };
  suggestions(): string[];
}

export const marketData: MarketDataProvider = {
  listMarkets: () => MARKETS,
  getMarket: (symbol) => MARKETS.find((m) => m.symbol.toLowerCase() === symbol.toLowerCase()),
  regime: () => MARKET_REGIME,
};

export const portfolioProvider: PortfolioProvider = {
  getPortfolio: () => PORTFOLIO,
};

export const executionProvider: ExecutionProvider = {
  openOrders: () => OPEN_ORDERS,
  tradeHistory: () => TRADES,
  getTrade: (id) => TRADES.find((t) => t.id === id),
};

export interface PreTradeInput {
  symbol: string;
  side: "long" | "short";
  notional: number;
  stopPct: number;
  targetR: number;
}

export interface PreTradeResult {
  equity: number;
  notional: number;
  stopPct: number;
  capitalAtRisk: number;
  accountRiskPct: number;
  estLiquidation: number;
  exposureAfter: number;
  correlationImpact: number;
  dailyRiskAfter: number;
  rr: number;
  status: "APPROVED" | "REVIEW" | "BLOCKED";
  breaches: string[];
}

export const riskEngine: RiskEngine = {
  state: () => RISK,
  today: () => TODAY,
  preTradeCheck: ({ symbol, side, notional, stopPct, targetR }) => {
    const equity = PORTFOLIO.equity;
    const capitalAtRisk = (notional * stopPct) / 100;
    const accountRiskPct = (capitalAtRisk / equity) * 100;
    const market = marketData.getMarket(symbol.split("/")[0] ?? symbol);
    const price = market?.price ?? 0;
    const estLiquidation =
      side === "long" ? price * (1 - stopPct / 100 - 0.14) : price * (1 + stopPct / 100 + 0.14);
    const exposureAfter = Math.round(((notional + 58_000) / equity) * 100);
    const correlationImpact = symbol.startsWith("ETH") || symbol.startsWith("SOL") ? 0.81 : 0.42;
    const dailyRiskAfter = Math.round(((TODAY.lossUsed + capitalAtRisk) / TODAY.lossLimit) * 100);

    const breaches: string[] = [];
    if (accountRiskPct > 1) breaches.push(`Account risk ${accountRiskPct.toFixed(2)}% exceeds your 1.0% per-trade limit`);
    if (exposureAfter > 35) breaches.push(`Portfolio exposure would reach ${exposureAfter}% (limit 35%)`);
    if (dailyRiskAfter > 80) breaches.push(`Daily risk utilisation would reach ${dailyRiskAfter}%`);
    if (correlationImpact > 0.75 && side === "long")
      breaches.push(`Correlated exposure: ${correlationImpact.toFixed(2)} against existing book`);

    return {
      equity,
      notional,
      stopPct,
      capitalAtRisk,
      accountRiskPct,
      estLiquidation,
      exposureAfter,
      correlationImpact,
      dailyRiskAfter,
      rr: targetR,
      status: breaches.length === 0 ? "APPROVED" : breaches.length > 2 ? "BLOCKED" : "REVIEW",
      breaches,
    };
  },
};

export const behaviorEngine: BehaviorEngine = {
  state: () => BEHAVIOR,
};

export function listRules(): TradingRule[] {
  return RULES;
}

export function listAlerts(): Alert[] {
  return ALERTS;
}

export function listConnections(): ExchangeConnection[] {
  return CONNECTIONS;
}

const AI_ANSWERS: { match: RegExp; answer: string; sources: string[] }[] = [
  {
    match: /risk score/i,
    answer:
      "Your risk score moved from 32 to 37 primarily because ETH and SOL exposure became highly correlated (0.81) while total leveraged exposure increased from 18% to 29% of equity. Behavioral risk contributes 11 of the 37 points, driven by trade frequency above your 30-day baseline.",
    sources: ["Risk Center → Factors", "Correlation matrix", "Behavior Engine"],
  },
  {
    match: /last 20 trades|analyz/i,
    answer:
      "Across your last 20 demo trades: expectancy +0.31R, win rate 58%, profit factor 1.64. Winners average 1.9R and losers -0.9R. The weakest cluster is trades 4+ within a single session — expectancy there is -0.22R.",
    sources: ["Journal", "Analytics → Expectancy"],
  },
  {
    match: /losing the most/i,
    answer:
      "Most capital is lost through stop widening (-$4,820 over 90 days) followed by loss chasing (-$3,240). Both are behavioral rather than analytical failures.",
    sources: ["Behavior → Patterns"],
  },
  {
    match: /overtrading|today/i,
    answer:
      "Not yet. You are at 7 trades today against a historical optimal range of 4–8. Win rate historically falls from 61% to 38% beyond 8 trades, so one more entry moves you into the degradation zone.",
    sources: ["Today state", "Behavior → Trade frequency"],
  },
  {
    match: /btc.*drop|drops? 8/i,
    answer:
      "A simulated 8% BTC drawdown maps to roughly -$7,900 portfolio impact (-6.2% of equity) given 0.89 BTC/ETH and 0.78 BTC/SOL correlations. No position reaches liquidation; margin utilisation would rise from 23% to 31%.",
    sources: ["Risk Center → Scenario (simulated)"],
  },
  {
    match: /derivatives|funding/i,
    answer:
      "BTC 8h funding is 0.0121% and rising, open interest +4.2% over 24h, long/short ratio 1.32. Positioning is moderately long-skewed but not yet at the levels that historically preceded long liquidations.",
    sources: ["Discover → Derivatives"],
  },
  {
    match: /compare/i,
    answer:
      "BTC: 14 trades, +$2,180, expectancy +0.44R. SOL: 9 trades, -$640, expectancy -0.11R. Your SOL trades are 2.3× shorter in duration and cluster in low-liquidity hours.",
    sources: ["Analytics → By asset"],
  },
  {
    match: /rule/i,
    answer:
      "Based on 90 days of demo history I would propose: (1) 20-minute cooldown after two consecutive losses, (2) confirmation required when size exceeds 1.4× your median, (3) hard warning past 8 trades per day. Combined estimated impact: +$6,100 over the period.",
    sources: ["Behavior → Patterns", "Automations"],
  },
];

export const aiProvider: AIProvider = {
  ask: (question) => {
    const hit = AI_ANSWERS.find((a) => a.match.test(question));
    return (
      hit ?? {
        answer:
          "I can answer that once the relevant data source is connected. In this demo environment I reason over simulated market, portfolio, execution and behavior data only.",
        sources: ["Demo environment"],
      }
    );
  },
  suggestions: () => [
    "Why is my risk score increasing?",
    "Analyze my last 20 trades.",
    "Where am I losing the most money?",
    "Am I overtrading today?",
    "What happens to my portfolio if BTC drops 8%?",
    "What changed in BTC derivatives?",
    "Compare my BTC and SOL performance.",
    "Build a risk rule based on my last 90 days.",
  ],
};