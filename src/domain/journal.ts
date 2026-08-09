import type { HyperliquidFill } from "@/data/account/hyperliquid-account";

export type JournalTrade = {
  id: string;
  coin: string;
  side: "LONG" | "SHORT" | "UNKNOWN";
  time: number;
  price: number;
  size: number;
  notional: number;
  closedPnl: number;
  fee: number;
  netPnl: number;
  direction: string;
  minutesSincePriorFill: number | null;
  afterLoss: boolean;
};

export type JournalAnalytics = {
  trades: JournalTrade[];
  total: number;
  winners: number;
  losers: number;
  winRate: number;
  grossPnl: number;
  fees: number;
  netPnl: number;
  avgWin: number;
  avgLoss: number;
  expectancy: number;
  profitFactor: number | null;
  maxLossStreak: number;
  postLossTrades: number;
  postLossNetPnl: number;
  fastReentries: number;
  behavioralFlags: Array<{
    key: "FAST_REENTRY" | "LOSS_STREAK" | "POST_LOSS_DEGRADATION" | "FEE_DRAG";
    severity: "INFO" | "WARNING" | "DANGER";
    title: string;
    detail: string;
  }>;
};

function sideFromDirection(direction: string): JournalTrade["side"] {
  const value = direction.toLowerCase();
  if (value.includes("long")) return "LONG";
  if (value.includes("short")) return "SHORT";
  return "UNKNOWN";
}

export function buildJournalAnalytics(fills: HyperliquidFill[]): JournalAnalytics {
  const ordered = [...fills].sort((a, b) => a.time - b.time);
  const trades: JournalTrade[] = ordered.map((fill, index) => {
    const previous = ordered[index - 1];
    const minutesSincePriorFill = previous ? Math.max(0, (fill.time - previous.time) / 60_000) : null;
    const afterLoss = Boolean(previous && previous.closedPnl - previous.fee < 0);
    const netPnl = fill.closedPnl - fill.fee;
    return {
      id: fill.hash ?? `${fill.coin}-${fill.time}-${index}`,
      coin: fill.coin,
      side: sideFromDirection(fill.direction),
      time: fill.time,
      price: fill.price,
      size: fill.size,
      notional: fill.price * fill.size,
      closedPnl: fill.closedPnl,
      fee: fill.fee,
      netPnl,
      direction: fill.direction,
      minutesSincePriorFill,
      afterLoss,
    };
  });

  const winners = trades.filter((trade) => trade.netPnl > 0);
  const losers = trades.filter((trade) => trade.netPnl < 0);
  const grossPnl = trades.reduce((sum, trade) => sum + trade.closedPnl, 0);
  const fees = trades.reduce((sum, trade) => sum + trade.fee, 0);
  const netPnl = trades.reduce((sum, trade) => sum + trade.netPnl, 0);
  const avgWin = winners.length ? winners.reduce((sum, trade) => sum + trade.netPnl, 0) / winners.length : 0;
  const avgLoss = losers.length ? losers.reduce((sum, trade) => sum + trade.netPnl, 0) / losers.length : 0;
  const grossWins = winners.reduce((sum, trade) => sum + trade.netPnl, 0);
  const grossLosses = Math.abs(losers.reduce((sum, trade) => sum + trade.netPnl, 0));

  let streak = 0;
  let maxLossStreak = 0;
  for (const trade of trades) {
    streak = trade.netPnl < 0 ? streak + 1 : 0;
    maxLossStreak = Math.max(maxLossStreak, streak);
  }

  const postLoss = trades.filter((trade) => trade.afterLoss);
  const postLossNetPnl = postLoss.reduce((sum, trade) => sum + trade.netPnl, 0);
  const fastReentries = postLoss.filter((trade) => (trade.minutesSincePriorFill ?? Infinity) <= 15).length;
  const behavioralFlags: JournalAnalytics["behavioralFlags"] = [];

  if (fastReentries >= 3) behavioralFlags.push({ key: "FAST_REENTRY", severity: "WARNING", title: "Fast re-entry after losses", detail: `${fastReentries} fills occurred within 15 minutes of a losing fill.` });
  if (maxLossStreak >= 3) behavioralFlags.push({ key: "LOSS_STREAK", severity: maxLossStreak >= 5 ? "DANGER" : "WARNING", title: "Loss-streak exposure", detail: `Maximum observed losing sequence is ${maxLossStreak} fills.` });
  if (postLoss.length >= 3 && postLossNetPnl < 0) behavioralFlags.push({ key: "POST_LOSS_DEGRADATION", severity: "DANGER", title: "Performance degrades after losses", detail: `Fills immediately following losses produced ${postLossNetPnl.toFixed(2)} USD net P&L.` });
  if (fees > Math.max(10, Math.abs(grossPnl) * 0.2)) behavioralFlags.push({ key: "FEE_DRAG", severity: "INFO", title: "Fee drag is material", detail: `${fees.toFixed(2)} USD in fees is material versus observed realized P&L.` });

  return {
    trades: [...trades].reverse(),
    total: trades.length,
    winners: winners.length,
    losers: losers.length,
    winRate: trades.length ? (winners.length / trades.length) * 100 : 0,
    grossPnl,
    fees,
    netPnl,
    avgWin,
    avgLoss,
    expectancy: trades.length ? netPnl / trades.length : 0,
    profitFactor: grossLosses > 0 ? grossWins / grossLosses : null,
    maxLossStreak,
    postLossTrades: postLoss.length,
    postLossNetPnl,
    fastReentries,
    behavioralFlags,
  };
}
