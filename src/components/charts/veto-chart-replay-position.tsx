import { useState } from "react";
import type { Candle } from "@/data/market/market-intelligence";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";
import { replayPositionResult, type ReplayPosition } from "@/domain/chart-replay-position";
import { formatVetoPrice } from "@/domain/veto-price-format";

export function VetoChartReplayPosition({ rows, interval, ru }: {
  rows: Candle[]; interval: AutoChartInterval; ru: boolean;
}) {
  const latest = rows.at(-1);
  const [side, setSide] = useState<ReplayPosition["side"]>("LONG");
  const [stop, setStop] = useState("");
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState("1000");
  const [fee, setFee] = useState("5");
  const [draft, setDraft] = useState<ReplayPosition | null>(null);
  const numbers = [Number(stop), Number(target), Number(amount), Number(fee)] as const;
  const [stopPrice, targetPrice, quoteNotional, feeBps] = numbers;
  const good = latest && numbers.every(Number.isFinite) && stopPrice > 0 && targetPrice > 0 &&
    quoteNotional > 0 && quoteNotional <= 1e8 && feeBps >= 0 && feeBps <= 100 &&
    (side === "LONG" ? stopPrice < latest.close && targetPrice > latest.close :
      stopPrice > latest.close && targetPrice < latest.close);
  const result = draft ? replayPositionResult(rows, interval, draft) : null;
  return <details className="veto-chart-studies" data-chart-replay-paper>
    <summary>{ru ? "Paper в реплее" : "Replay Paper"}</summary>
    <p>{ru ? "Симуляция со следующего открытия. При двойном касании внутри свечи первым считается стоп." :
      "Simulated entry at the next open. If both levels touch inside a bar, the stop fills first."}</p>
    {!draft ? <form className="vc-chart-workspace-options" onSubmit={event => {
      event.preventDefault();
      if (good && latest) setDraft({ after: latest.closeTime, side, stop: stopPrice, target: targetPrice, quoteNotional, feeBps });
    }}>
      <label>{ru ? "Сторона" : "Side"} <select value={side} onChange={event => setSide(event.target.value === "SHORT" ? "SHORT" : "LONG")}>
        <option value="LONG">Long</option><option value="SHORT">Short</option>
      </select></label>
      <label>Stop <input type="number" step="any" min="0" value={stop} onChange={event => setStop(event.target.value)} /></label>
      <label>Target <input type="number" step="any" min="0" value={target} onChange={event => setTarget(event.target.value)} /></label>
      <label>{ru ? "Номинал (валюта котировки)" : "Notional (quote units)"} <input type="number" step="any" min="0"
        value={amount} onChange={event => setAmount(event.target.value)} /></label>
      <label>{ru ? "Комиссия (bps/сторона)" : "Fee (bps/side)"} <input type="number" step="any" min="0" max="100"
        value={fee} onChange={event => setFee(event.target.value)} /></label>
      <button type="submit" disabled={!good}>{ru ? "Открыть симуляцию" : "Arm simulation"}</button>
    </form> : <>
      <p role="status" data-replay-trade-state={result?.state}>{draft.side} · {
        result?.state === "OPEN" ? (ru ? "Вход" : "Entry") + " " + formatVetoPrice(result.entry) + " · PnL " + result.markedPnl.toFixed(2) :
        result?.state === "CLOSED" ? result.outcome + " · " + formatVetoPrice(result.entry) + " → " + formatVetoPrice(result.exit) +
          " · PnL " + result.pnl.toFixed(2) + (ru ? " · комиссии " : " · fees ") + result.fees.toFixed(2) :
        result?.state === "GAP" ? (ru ? "Разрыв свечей" : "Candle gap") :
        result?.state === "INVALID_OPEN" ? (ru ? "Открытие за пределами уровней" : "Open was outside the levels") :
        (ru ? "Ожидаем следующую свечу" : "Awaiting next candle")}</p>
      <button type="button" onClick={() => setDraft(null)}>{ru ? "Очистить симуляцию" : "Clear simulation"}</button>
    </>}
  </details>;
}
