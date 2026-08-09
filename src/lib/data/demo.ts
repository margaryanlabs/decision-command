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

function spark(seed: number, n = 32): number[] {
  const out: number[] = [];
  let v = 100;
  let s = seed;
  for (let i = 0; i < n; i++) {
    s = (s * 9301 + 49297) % 233280;
    v += (s / 233280 - 0.48) * 4;
    out.push(Number(v.toFixed(2)));
  }
  return out;
}

export const MARKETS: Market[] = [
  {
    symbol: "BTC",
    name: "Bitcoin",
    price: 93412.5,
    change24h: 1.84,
    volume24h: 41_820_000_000,
    openInterest: 18_940_000_000,
    funding: 0.0121,
    longShort: 1.32,
    momentum: 68,
    liquidity: 96,
    moneysetScore: 74,
    sparkline: spark(11),
  },
  {
    symbol: "ETH",
    name: "Ethereum",
    price: 3182.14,
    change24h: 2.61,
    volume24h: 19_240_000_000,
    openInterest: 9_120_000_000,
    funding: 0.0164,
    longShort: 1.47,
    momentum: 72,
    liquidity: 92,
    moneysetScore: 69,
    sparkline: spark(23),
  },
  {
    symbol: "SOL",
    name: "Solana",
    price: 187.42,
    change24h: -1.24,
    volume24h: 6_410_000_000,
    openInterest: 3_480_000_000,
    funding: 0.0208,
    longShort: 1.61,
    momentum: 54,
    liquidity: 81,
    moneysetScore: 58,
    sparkline: spark(37),
  },
  {
    symbol: "BNB",
    name: "BNB",
    price: 612.08,
    change24h: 0.42,
    volume24h: 1_940_000_000,
    openInterest: 890_000_000,
    funding: 0.0064,
    longShort: 1.08,
    momentum: 46,
    liquidity: 77,
    moneysetScore: 51,
    sparkline: spark(53),
  },
  {
    symbol: "XRP",
    name: "XRP",
    price: 2.114,
    change24h: -2.86,
    volume24h: 3_120_000_000,
    openInterest: 1_240_000_000,
    funding: -0.0042,
    longShort: 0.86,
    momentum: 31,
    liquidity: 74,
    moneysetScore: 38,
    sparkline: spark(67),
  },
  {
    symbol: "DOGE",
    name: "Dogecoin",
    price: 0.1642,
    change24h: -3.94,
    volume24h: 2_010_000_000,
    openInterest: 740_000_000,
    funding: -0.0091,
    longShort: 0.79,
    momentum: 24,
    liquidity: 63,
    moneysetScore: 29,
    sparkline: spark(83),
  },
  {
    symbol: "HYPE",
    name: "Hyperliquid",
    price: 34.72,
    change24h: 5.18,
    volume24h: 812_000_000,
    openInterest: 402_000_000,
    funding: 0.0312,
    longShort: 1.94,
    momentum: 84,
    liquidity: 52,
    moneysetScore: 61,
    sparkline: spark(97),
  },
];

export const MARKET_REGIME: "RISK ON" | "NEUTRAL" | "RISK OFF" = "NEUTRAL";

const equityCurve = Array.from({ length: 60 }, (_, i) => {
  const base = 112_000;
  const drift = i * 260;
  const wave = Math.sin(i / 4.2) * 2400 + Math.sin(i / 11) * 3200;
  return {
    d: `D-${60 - i}`,
    v: Math.round(base + drift + wave),
  };
});

export const PORTFOLIO: Portfolio = {
  equity: 128_420.37,
  cash: 38_210.11,
  spot: 51_920.4,
  futures: 31_480.86,
  defi: 6_809.0,
  todayPnl: 2_481.12,
  todayPnlPct: 1.97,
  unrealized: 3_942.55,
  realized: 1_284.4,
  available: 62_140.2,
  marginUsed: 18_940.7,
  leverage: 1.42,
  allocation: [
    { label: "BTC", value: 34 },
    { label: "ETH", value: 22 },
    { label: "SOL", value: 13 },
    { label: "HYPE", value: 6 },
    { label: "DeFi", value: 5 },
    { label: "Stables", value: 20 },
  ],
  equityCurve,
  positions: [
    {
      id: "p1",
      symbol: "BTC/USDT",
      side: "long",
      size: 24_800,
      entry: 91_240,
      mark: 93_412.5,
      leverage: 3,
      liquidation: 71_820,
      unrealized: 590.4,
      margin: 8_266,
      venue: "Binance",
    },
    {
      id: "p2",
      symbol: "ETH/USDT",
      side: "long",
      size: 18_400,
      entry: 3_061.2,
      mark: 3_182.14,
      leverage: 2,
      liquidation: 1_642.9,
      unrealized: 727.1,
      margin: 9_200,
      venue: "Bybit",
    },
    {
      id: "p3",
      symbol: "SOL/USDT",
      side: "long",
      size: 9_600,
      entry: 192.4,
      mark: 187.42,
      leverage: 3,
      liquidation: 138.1,
      unrealized: -248.6,
      margin: 3_200,
      venue: "Bybit",
    },
    {
      id: "p4",
      symbol: "XRP/USDT",
      side: "short",
      size: 5_200,
      entry: 2.184,
      mark: 2.114,
      leverage: 2,
      liquidation: 3.09,
      unrealized: 166.6,
      margin: 2_600,
      venue: "OKX",
    },
  ],
};

export const OPEN_ORDERS: Order[] = [
  {
    id: "o1",
    symbol: "BTC/USDT",
    side: "long",
    type: "limit",
    price: 91_100,
    size: 6_000,
    status: "open",
    placedAt: "09:42",
  },
  {
    id: "o2",
    symbol: "SOL/USDT",
    side: "long",
    type: "stop",
    price: 178.4,
    size: 9_600,
    status: "open",
    placedAt: "10:18",
  },
  {
    id: "o3",
    symbol: "ETH/USDT",
    side: "short",
    type: "trigger",
    price: 3_340,
    size: 4_200,
    status: "open",
    placedAt: "11:05",
  },
];

export const RISK: RiskState = {
  score: 37,
  band: "CONTROLLED",
  factors: [
    { label: "Portfolio exposure", points: 9, detail: "Net exposure 29% of equity" },
    { label: "Position concentration", points: 7, detail: "BTC + ETH = 56% of risk capital" },
    { label: "Correlation", points: 6, detail: "SOL / ETH 30d correlation 0.81" },
    { label: "Recent drawdown", points: 4, detail: "-2.1% from 7d equity high" },
    { label: "Behavioral risk", points: 11, detail: "Elevated trade frequency vs baseline" },
  ],
  netLongPct: 34,
  netShortPct: 5,
  marginUtilization: 23,
  dailyUsed: 1_240,
  dailyLimit: 3_000,
  weeklyUsed: 3_910,
  weeklyLimit: 9_000,
  drawdown: -2.1,
  varPlaceholder: 4_120,
  exposure: [
    { bucket: "BTC", pct: 34 },
    { bucket: "ETH", pct: 22 },
    { bucket: "SOL", pct: 13 },
    { bucket: "Memecoins", pct: 3 },
    { bucket: "DeFi", pct: 5 },
    { bucket: "AI", pct: 3 },
    { bucket: "Stablecoins", pct: 20 },
  ],
  correlationAssets: ["BTC", "ETH", "SOL", "HYPE", "XRP", "DOGE"],
  correlation: [],
  limits: [
    { label: "Max risk / trade", value: "1.0%" },
    { label: "Max daily loss", value: "$3,000" },
    { label: "Max weekly loss", value: "$9,000" },
    { label: "Max leverage", value: "5×" },
    { label: "Max portfolio concentration", value: "35%" },
    { label: "Max correlated exposure", value: "45%" },
    { label: "Max trades / day", value: "8" },
    { label: "Cooling period after 2 losses", value: "20 min" },
  ],
};

const corrValues: Record<string, number> = {
  "BTC-ETH": 0.89,
  "BTC-SOL": 0.78,
  "BTC-HYPE": 0.54,
  "BTC-XRP": 0.61,
  "BTC-DOGE": 0.66,
  "ETH-SOL": 0.81,
  "ETH-HYPE": 0.58,
  "ETH-XRP": 0.6,
  "ETH-DOGE": 0.69,
  "SOL-HYPE": 0.63,
  "SOL-XRP": 0.52,
  "SOL-DOGE": 0.71,
  "HYPE-XRP": 0.34,
  "HYPE-DOGE": 0.41,
  "XRP-DOGE": 0.74,
};
RISK.correlation = RISK.correlationAssets.flatMap((a) =>
  RISK.correlationAssets.map((b) => ({
    a,
    b,
    v: a === b ? 1 : (corrValues[`${a}-${b}`] ?? corrValues[`${b}-${a}`] ?? 0.5),
  })),
);

export const TODAY: TodayState = {
  trades: 7,
  pnl: 1_284,
  winRate: 57,
  riskUsed: 41,
  lossUsed: 1_240,
  lossLimit: 3_000,
};

export const BEHAVIOR: BehaviorState = {
  state: "FOCUSED",
  behaviorRisk: 24,
  disciplineScore: 82,
  sessionMinutes: 47,
  lossStreak: 1,
  signals: [
    { label: "Position sizing", status: "ok", detail: "No abnormal position sizing detected" },
    { label: "Revenge trading", status: "ok", detail: "No revenge trading pattern in session" },
    { label: "Trade frequency", status: "watch", detail: "7 trades — baseline range 4–8" },
    { label: "Loss streak", status: "ok", detail: "1 consecutive loss" },
    { label: "Session length", status: "ok", detail: "47 min — median session 96 min" },
  ],
  scores: [
    { label: "Discipline", value: 82 },
    { label: "Plan adherence", value: 78 },
    { label: "Stop discipline", value: 71 },
    { label: "Sizing discipline", value: 84 },
    { label: "Impulse", value: 26, inverse: true },
    { label: "Revenge trading risk", value: 31, inverse: true },
    { label: "Overtrading", value: 38, inverse: true },
    { label: "Loss chasing", value: 44, inverse: true },
    { label: "FOMO", value: 35, inverse: true },
  ],
  trajectory: Array.from({ length: 30 }, (_, i) => ({
    d: `D-${30 - i}`,
    v: Math.round(66 + Math.sin(i / 3.4) * 7 + i * 0.45),
  })),
  patterns: [
    {
      id: "bp1",
      name: "LOSS CHASING",
      description:
        "Your average position size increases 41% after a realized loss above $500, and win rate on those trades falls to 39%.",
      confidence: 87,
      impact90d: -3_240,
      suggestedRule: "20-minute cooldown after two consecutive losses.",
    },
    {
      id: "bp2",
      name: "SESSION FATIGUE",
      description:
        "You perform 23% worse after three consecutive trades inside a single session.",
      confidence: 74,
      impact90d: -1_910,
      suggestedRule: "Behavioral warning after the 3rd trade in a 2-hour window.",
    },
    {
      id: "bp3",
      name: "NIGHT SESSION EXPECTANCY",
      description:
        "Trades opened between 01:00–03:00 have produced negative expectancy across 90 days.",
      confidence: 69,
      impact90d: -2_120,
      suggestedRule: "Require confirmation for entries between 01:00–03:00.",
    },
    {
      id: "bp4",
      name: "STOP WIDENING",
      description:
        "Moving stop-loss farther from entry has cost approximately $4,820 over the last 90 days.",
      confidence: 91,
      impact90d: -4_820,
      suggestedRule: "Lock invalidation level after entry; require confirmation to widen.",
    },
    {
      id: "bp5",
      name: "TRADE COUNT DEGRADATION",
      description:
        "Your win rate falls from 61% to 38% when you exceed eight trades per day.",
      confidence: 82,
      impact90d: -2_640,
      suggestedRule: "Warn before new trades beyond 8 trades per day.",
    },
  ],
};

export const ALERTS: Alert[] = [
  {
    id: "a1",
    severity: "warn",
    title: "ETH exposure approaching concentration limit",
    reason: "ETH is 22% of equity; your configured maximum concentration is 35% and rising.",
    action: "Review ETH sizing",
    time: "12:41",
  },
  {
    id: "a2",
    severity: "warn",
    title: "SOL and ETH positions show 0.81 correlation",
    reason: "Combined correlated exposure is 35% of equity — effectively one directional bet.",
    action: "Inspect correlation matrix",
    time: "12:12",
  },
  {
    id: "a3",
    severity: "critical",
    title: "Average position size 31% above 30-day baseline",
    reason: "Median size $6,100 vs $8,000 today. Historically this precedes lower win rate.",
    action: "Open behavior report",
    time: "11:58",
  },
  {
    id: "a4",
    severity: "info",
    title: "BTC perpetual funding entered elevated zone",
    reason: "8h funding at 0.0121% and rising across major venues.",
    action: "Open BTC derivatives",
    time: "11:20",
  },
  {
    id: "a5",
    severity: "info",
    title: "5 consecutive intraday trades reached",
    reason: "You have historically underperformed after 5 consecutive intraday trades.",
    action: "Review session",
    time: "10:44",
  },
];

export const RULES: TradingRule[] = [
  {
    id: "r1",
    condition: "Daily loss > 3% of equity",
    action: "Warn before new trades",
    enabled: true,
    origin: "user",
  },
  {
    id: "r2",
    condition: "3 consecutive losses",
    action: "Recommend 20-minute cooldown",
    enabled: true,
    origin: "moneyset",
  },
  {
    id: "r3",
    condition: "Risk per trade > 1%",
    action: "Require confirmation",
    enabled: true,
    origin: "user",
  },
  {
    id: "r4",
    condition: "Portfolio concentration > 35%",
    action: "Notify",
    enabled: true,
    origin: "user",
  },
  {
    id: "r5",
    condition: "Funding > 0.03% / 8h",
    action: "Notify",
    enabled: false,
    origin: "moneyset",
  },
  {
    id: "r6",
    condition: "Trade frequency above historical optimal range",
    action: "Behavioral warning",
    enabled: true,
    origin: "moneyset",
  },
];

export const CONNECTIONS: ExchangeConnection[] = [
  { id: "c1", name: "Binance", kind: "exchange", status: "read-only", note: "Demo adapter — no live keys" },
  { id: "c2", name: "Bybit", kind: "exchange", status: "trading", note: "Demo adapter — simulated execution" },
  { id: "c3", name: "OKX", kind: "exchange", status: "read-only", note: "Demo adapter" },
  { id: "c4", name: "Coinbase", kind: "exchange", status: "disconnected", note: "Not connected" },
  { id: "c5", name: "Kraken", kind: "exchange", status: "disconnected", note: "Not connected" },
  { id: "c6", name: "Ethereum wallet", kind: "wallet", status: "read-only", note: "0x71c…9f2 (demo)" },
  { id: "c7", name: "Solana wallet", kind: "wallet", status: "read-only", note: "8Hq…kQ1 (demo)" },
  { id: "c8", name: "Base wallet", kind: "wallet", status: "disconnected", note: "Not connected" },
];

const strategies = ["Trend continuation", "Range fade", "Breakout", "Liquidity sweep", "Mean reversion"];

export const TRADES: Trade[] = Array.from({ length: 24 }, (_, i): Trade => {
  const m = MARKETS[i % 5]!;
  const strategy = strategies[i % strategies.length]!;
  const win = i % 3 !== 1;
  const side = i % 4 === 3 ? "short" : "long";
  const entry = Number((m.price * (1 - (i % 7) * 0.002)).toFixed(4));
  const rMultiple = Number((win ? 0.8 + (i % 5) * 0.42 : -(0.6 + (i % 3) * 0.25)).toFixed(2));
  const pnl = Number((rMultiple * 168).toFixed(2));
  const violated = i % 5 === 1 ? ["Stop moved after entry"] : i % 7 === 3 ? ["Size above 1% risk"] : [];
  return {
    id: `t${i + 1}`,
    symbol: `${m.symbol}/USDT`,
    side,
    entry,
    exit: Number((entry * (1 + (win ? 0.011 : -0.008) * (side === "long" ? 1 : -1))).toFixed(4)),
    size: 4_000 + (i % 6) * 1_200,
    pnl,
    rMultiple,
    durationMin: 18 + (i % 9) * 27,
    strategy,
    openedAt: `2026-08-${String(9 - (i % 9)).padStart(2, "0")} ${String(8 + (i % 12)).padStart(2, "0")}:${String((i * 7) % 60).padStart(2, "0")}`,
    emotionalFlag: i % 6 === 4,
    rulesFollowed:
      violated.length === 0
        ? ["Defined invalidation", "Risk ≤ 1%", "Within daily trade limit"]
        : ["Defined invalidation"],
    rulesViolated: violated,
    marketContext:
      m.change24h > 0
        ? `${m.symbol} trading above 4h value area, funding mildly positive.`
        : `${m.symbol} below prior day low, funding compressed.`,
    aiReview: win
      ? "Thesis and execution aligned. Entry was within 0.3% of the planned level and the position was managed to plan."
      : "Your market thesis was directionally correct, but execution quality was reduced by entering 1.8% above your planned level.",
    behaviorContext:
      i % 6 === 4
        ? "Opened 4 minutes after a realized loss — flagged as an emotional entry."
        : "Entered inside your historically strongest session window.",
  };
});