import type { HyperliquidFill } from "@/data/account/hyperliquid-account";

export type ReconstructedTrade = {
  id: string;
  coin: string;
  side: "LONG" | "SHORT";
  openedAt: number;
  closedAt: number;
  durationMin: number;
  averageEntry: number;
  averageExit: number;
  maxSize: number;
  entryNotional: number;
  exitNotional: number;
  realizedPnl: number;
  fees: number;
  netPnl: number;
  fillCount: number;
  scaleIns: number;
  scaleOuts: number;
  returnOnEntryPct: number;
};

type OpenTrade = {
  coin: string;
  side: "LONG" | "SHORT";
  openedAt: number;
  qty: number;
  maxSize: number;
  entryQty: number;
  entryNotional: number;
  exitQty: number;
  exitNotional: number;
  realizedPnl: number;
  fees: number;
  fillCount: number;
  scaleIns: number;
  scaleOuts: number;
};

function action(fill: HyperliquidFill) {
  const dir = fill.direction.toLowerCase();
  if (dir.includes("open long")) return { kind: "OPEN" as const, side: "LONG" as const };
  if (dir.includes("open short")) return { kind: "OPEN" as const, side: "SHORT" as const };
  if (dir.includes("close long")) return { kind: "CLOSE" as const, side: "LONG" as const };
  if (dir.includes("close short")) return { kind: "CLOSE" as const, side: "SHORT" as const };
  return null;
}

function finish(open: OpenTrade, closedAt: number, sequence: number): ReconstructedTrade {
  const averageEntry = open.entryQty > 0 ? open.entryNotional / open.entryQty : 0;
  const averageExit = open.exitQty > 0 ? open.exitNotional / open.exitQty : 0;
  const netPnl = open.realizedPnl - open.fees;
  return {
    id: `${open.coin}-${open.openedAt}-${sequence}`,
    coin: open.coin,
    side: open.side,
    openedAt: open.openedAt,
    closedAt,
    durationMin: Math.max(0, (closedAt - open.openedAt) / 60_000),
    averageEntry,
    averageExit,
    maxSize: open.maxSize,
    entryNotional: open.entryNotional,
    exitNotional: open.exitNotional,
    realizedPnl: open.realizedPnl,
    fees: open.fees,
    netPnl,
    fillCount: open.fillCount,
    scaleIns: open.scaleIns,
    scaleOuts: open.scaleOuts,
    returnOnEntryPct: open.entryNotional > 0 ? (netPnl / open.entryNotional) * 100 : 0,
  };
}

export function reconstructTrades(fills: HyperliquidFill[]): ReconstructedTrade[] {
  const sorted = [...fills].sort((a, b) => a.time - b.time);
  const openByCoin = new Map<string, OpenTrade>();
  const completed: ReconstructedTrade[] = [];
  let sequence = 0;

  for (const fill of sorted) {
    const parsed = action(fill);
    if (!parsed || fill.size <= 0) continue;
    let open = openByCoin.get(fill.coin);

    if (parsed.kind === "OPEN") {
      if (!open || open.side !== parsed.side) {
        open = {
          coin: fill.coin,
          side: parsed.side,
          openedAt: fill.time,
          qty: 0,
          maxSize: 0,
          entryQty: 0,
          entryNotional: 0,
          exitQty: 0,
          exitNotional: 0,
          realizedPnl: 0,
          fees: 0,
          fillCount: 0,
          scaleIns: 0,
          scaleOuts: 0,
        };
        openByCoin.set(fill.coin, open);
      } else if (open.qty > 0) {
        open.scaleIns += 1;
      }

      open.qty += fill.size;
      open.maxSize = Math.max(open.maxSize, open.qty);
      open.entryQty += fill.size;
      open.entryNotional += fill.size * fill.price;
      open.fees += fill.fee;
      open.fillCount += 1;
      continue;
    }

    if (!open || open.side !== parsed.side) continue;
    const closeQty = Math.min(fill.size, open.qty);
    if (closeQty <= 0) continue;
    if (closeQty < open.qty) open.scaleOuts += 1;

    open.qty = Math.max(0, open.qty - closeQty);
    open.exitQty += closeQty;
    open.exitNotional += closeQty * fill.price;
    open.realizedPnl += fill.closedPnl;
    open.fees += fill.fee;
    open.fillCount += 1;

    if (open.qty <= 1e-10) {
      completed.push(finish(open, fill.time, sequence++));
      openByCoin.delete(fill.coin);
    }
  }

  return completed.sort((a, b) => b.closedAt - a.closedAt);
}

export function summarizeReconstructedTrades(trades: ReconstructedTrade[]) {
  const wins = trades.filter((trade) => trade.netPnl > 0);
  const losses = trades.filter((trade) => trade.netPnl < 0);
  const netPnl = trades.reduce((sum, trade) => sum + trade.netPnl, 0);
  const grossWins = wins.reduce((sum, trade) => sum + trade.netPnl, 0);
  const grossLosses = Math.abs(losses.reduce((sum, trade) => sum + trade.netPnl, 0));
  const averageDurationMin = trades.length ? trades.reduce((sum, trade) => sum + trade.durationMin, 0) / trades.length : 0;
  let maxLossStreak = 0;
  let streak = 0;
  for (const trade of [...trades].sort((a, b) => a.closedAt - b.closedAt)) {
    streak = trade.netPnl < 0 ? streak + 1 : 0;
    maxLossStreak = Math.max(maxLossStreak, streak);
  }
  return {
    total: trades.length,
    netPnl,
    winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
    expectancy: trades.length ? netPnl / trades.length : 0,
    profitFactor: grossLosses > 0 ? grossWins / grossLosses : null,
    averageDurationMin,
    maxLossStreak,
  };
}
