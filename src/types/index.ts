export type Side = "long" | "short";
export type Severity = "info" | "warn" | "critical";

export interface Asset {
  symbol: string;
  name: string;
  sector: "L1" | "L2" | "DeFi" | "AI" | "Meme" | "Exchange" | "Stable";
  chain: string;
}

export interface Market {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  volume24h: number;
  openInterest: number;
  funding: number;
  longShort: number;
  momentum: number;
  liquidity: number;
  moneysetScore: number;
  sparkline: number[];
}

export interface Position {
  id: string;
  symbol: string;
  side: Side;
  size: number;
  entry: number;
  mark: number;
  leverage: number;
  liquidation: number;
  unrealized: number;
  margin: number;
  venue: string;
}

export interface Order {
  id: string;
  symbol: string;
  side: Side;
  type: "market" | "limit" | "stop" | "trigger";
  price: number;
  size: number;
  status: "open" | "filled" | "cancelled";
  placedAt: string;
}

export interface Trade {
  id: string;
  symbol: string;
  side: Side;
  entry: number;
  exit: number;
  size: number;
  pnl: number;
  rMultiple: number;
  durationMin: number;
  strategy: string;
  openedAt: string;
  emotionalFlag: boolean;
  rulesFollowed: string[];
  rulesViolated: string[];
  marketContext: string;
  aiReview: string;
  behaviorContext: string;
}

export interface Portfolio {
  equity: number;
  cash: number;
  spot: number;
  futures: number;
  defi: number;
  todayPnl: number;
  todayPnlPct: number;
  unrealized: number;
  realized: number;
  available: number;
  marginUsed: number;
  leverage: number;
  allocation: { label: string; value: number }[];
  equityCurve: { d: string; v: number }[];
  positions: Position[];
}

export interface RiskFactor {
  label: string;
  points: number;
  detail: string;
}

export interface RiskState {
  score: number;
  band: "LOW" | "CONTROLLED" | "ELEVATED" | "HIGH" | "CRITICAL";
  factors: RiskFactor[];
  netLongPct: number;
  netShortPct: number;
  marginUtilization: number;
  dailyUsed: number;
  dailyLimit: number;
  weeklyUsed: number;
  weeklyLimit: number;
  drawdown: number;
  varPlaceholder: number;
  exposure: { bucket: string; pct: number }[];
  correlation: { a: string; b: string; v: number }[];
  correlationAssets: string[];
  limits: { label: string; value: string }[];
}

export interface BehaviorSignal {
  label: string;
  status: "ok" | "watch" | "alert";
  detail: string;
}

export type TradingState =
  | "CALM"
  | "FOCUSED"
  | "ELEVATED"
  | "IMPULSIVE"
  | "REVENGE RISK"
  | "FATIGUED"
  | "OVERTRADING";

export interface BehaviorState {
  state: TradingState;
  behaviorRisk: number;
  disciplineScore: number;
  sessionMinutes: number;
  lossStreak: number;
  signals: BehaviorSignal[];
  scores: { label: string; value: number; inverse?: boolean }[];
  trajectory: { d: string; v: number }[];
  patterns: BehaviorPattern[];
}

export interface BehaviorPattern {
  id: string;
  name: string;
  description: string;
  confidence: number;
  impact90d: number;
  suggestedRule: string;
}

export interface Alert {
  id: string;
  severity: Severity;
  title: string;
  reason: string;
  action: string;
  time: string;
}

export interface TradingRule {
  id: string;
  condition: string;
  action: string;
  enabled: boolean;
  origin: "user" | "moneyset";
}

export interface ExchangeConnection {
  id: string;
  name: string;
  kind: "exchange" | "wallet";
  status: "connected" | "read-only" | "trading" | "disconnected";
  note: string;
}

export interface TodayState {
  trades: number;
  pnl: number;
  winRate: number;
  riskUsed: number;
  lossUsed: number;
  lossLimit: number;
}