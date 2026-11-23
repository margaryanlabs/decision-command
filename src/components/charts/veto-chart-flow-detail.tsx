import { useMemo, useState } from "react";
import { CHART_DEPTH_SPACING_MS, CHART_FLOW_WINDOW_MS, chartBookDepthReadout, chartDepthHistory, chartTradeValueArea, deriveChartTradeFlow, type FlowRow } from "@/domain/chart-order-flow";
import type { VetoLiveBook, VetoLiveTrade } from "@/domain/veto-live-market";
import { formatVetoPrice } from "@/domain/veto-price-format";
import "./veto-chart-workspace.css";

const quantity = (value: number) => new Intl.NumberFormat("en-US", {
  maximumSignificantDigits: 7,
}).format(value);
const time = (stamp: number) => new Date(stamp).toISOString().slice(11, 19) + " UTC";

function PriceRows({ rows, ru, poc }: { rows: FlowRow[]; ru: boolean; poc?: number }) {
  const sorted = [...rows].sort((a, b) => b.buy + b.sell - a.buy - a.sell).slice(0, 18).sort((a,b) => b.price - a.price);
  const maximum = Math.max(1e-10, ...sorted.map(row => row.buy + row.sell));
  return <table className="vc-chart-flow-profile">
    <thead><tr><th>{ru ? "Цена" : "Price"}</th><th>{ru ? "Продажи" : "Sell"}</th>
      <th>{ru ? "Покупки" : "Buy"}</th><th>{ru ? "Объём" : "Volume"}</th></tr></thead>
    <tbody>{sorted.map(row => {
      const imbalance = row.buy >= row.sell * 3 ? "buy" : row.sell >= row.buy * 3 ? "sell" : undefined;
      return <tr key={row.price}>
        <th scope="row">{formatVetoPrice(row.price)}{row.price === poc && <small className="vc-flow-poc"> POC</small>}</th>
        <td data-flow-imbalance={imbalance === "sell" ? "sell" : undefined}>{quantity(row.sell)}</td>
        <td data-flow-imbalance={imbalance === "buy" ? "buy" : undefined}>{quantity(row.buy)}</td>
        <td><span className="vc-chart-flow-bar" aria-hidden="true" style={{ width: (row.sell + row.buy) / maximum * 100 + "%" }} />
          <span>{quantity(row.sell + row.buy)}</span></td>
      </tr>;
    })}</tbody>
  </table>;
}

function DepthHeatMap({ books, symbol, now, ru, venueLabel }: { books: readonly VetoLiveBook[]; symbol: string; now: number; ru: boolean; venueLabel: string }) {
  const frames = useMemo(() => chartDepthHistory(books, symbol, now), [books, symbol, now]);
  if (!frames.length) return <p>{ru ? "Ожидаем снимки стакана." : "Awaiting book snapshots."}</p>;
  const latest = frames.at(-1)!;
  const depth = chartBookDepthReadout(latest);
  const newestSlot = Math.floor(latest.observedAt / CHART_DEPTH_SPACING_MS);
  const firstSlot = newestSlot - CHART_FLOW_WINDOW_MS / CHART_DEPTH_SPACING_MS + 1;
  const levels = frames.flatMap(book => [...book.bids.slice(0, 10), ...book.asks.slice(0, 10)]);
  const min = Math.min(...levels.map(level => level.price));
  const max = Math.max(...levels.map(level => level.price));
  const maxSize = Math.max(...levels.map(level => level.size));
  return <>
    <p>{ru ? "Объём заявок" : "Resting order-book depth"} · {venueLabel} · {frames.length}</p>
    {depth && <p data-chart-depth-summary>{ru ? "Спред" : "Spread"} {formatVetoPrice(depth.spread)} · {quantity(depth.spreadBps)} bps
      {" · "}{ru ? "Дисбаланс заявок" : "Resting imbalance"} {(depth.imbalance * 100).toFixed(1)}% · {
        depth.bidLevels}/{depth.askLevels} {ru ? "уровней bid/ask" : "bid/ask levels"}</p>}
    <svg className="vc-chart-depth-plot" viewBox="0 0 600 150" role="img"
      aria-label={ru ? "Тепловая карта снимков L2" : "L2 snapshot heatmap"}>
      {frames.map(book => {
        const x = (Math.floor(book.observedAt / CHART_DEPTH_SPACING_MS) - firstSlot) * 10;
        return <g key={book.observedAt}>
          {([["bid", book.bids, "#45a185"], ["ask", book.asks, "#bd5e68"]] as const).flatMap(([side, rows, color]) =>
            rows.slice(0, 10).map(level => <rect key={side + level.price} x={x}
              y={7 + (max - level.price) / Math.max(max - min, max * 1e-9) * 135}
              width="9" height="3" fill={color} opacity={.12 + .88 * Math.sqrt(level.size / maxSize)}>
              <title>{side} {formatVetoPrice(level.price)} · {quantity(level.size)} · {time(book.observedAt)}</title>
            </rect>))}
        </g>;
      })}
    </svg>
    <small>{formatVetoPrice(min)}–{formatVetoPrice(max)} · {time(frames[0]!.observedAt)}–{time(latest.observedAt)} · {
      ru ? "Пробелы сохраняются" : "Gaps preserved"}</small>
  </>;
}

export function VetoChartFlowDetail({ symbol, trades, books, tradesCurrent, bookCurrent, now, ru, venueLabel="Hyperliquid" }: {
  symbol: string; trades: VetoLiveTrade[]; books: VetoLiveBook[];
  tradesCurrent: boolean; bookCurrent: boolean; now: number; ru: boolean; venueLabel?: string;
}) {
  const [view, setView] = useState<"footprint" | "profile" | "depth">("footprint");
  const [period, setPeriod] = useState(60_000);
  const flow = useMemo(() => deriveChartTradeFlow(tradesCurrent ? trades : [], symbol, now, period), [tradesCurrent, trades, symbol, now, period]);
  const area = useMemo(() => chartTradeValueArea(flow.profile), [flow.profile]);
  return <div className="vc-chart-flow-detail" data-chart-flow-detail>
    <div className="v54-choices" role="group" aria-label={ru ? "Объём и ликвидность" : "Volume and liquidity"}>
      {([["footprint", "Footprint"], ["profile", ru ? "Профиль объёма" : "Volume profile"], ["depth", ru ? "Карта L2" : "L2 heatmap"]] as const)
        .map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}
      {view === "footprint" && <select aria-label={ru ? "Интервал Footprint" : "Footprint interval"} value={period}
        onChange={event => setPeriod(event.target.value === "300000" ? 300_000 : 60_000)}>
        <option value="60000">1m</option><option value="300000">5m</option>
      </select>}
    </div>
    {view === "depth" ? <DepthHeatMap books={bookCurrent ? books : []} symbol={symbol} now={now} ru={ru} venueLabel={venueLabel} /> :
      flow.first !== null && flow.last !== null ? <>
        <p>{ru ? "Наблюдаемые сделки" : "Observed executions"} · {venueLabel} · {ru ? "объём в базовом активе" : "volume in base units"} · {
          flow.count} · {time(flow.first)}–{time(flow.last)}</p>
        <small>{ru ? "Показано до 18 уровней с наибольшим объёмом. Покрытие ограничено текущим подключением." :
          "Up to 18 highest-volume price levels. Coverage is limited to the current connection."}</small>
        <small>{ru ? "Цвет выделяет дисбаланс от 3:1 на одной цене." :
          "Color highlights imbalance of 3:1 or greater at the same price."}</small>
        {view === "profile" ? <>
          {area && <p data-chart-value-area>POC {formatVetoPrice(area.poc)} · {
            ru ? "Зона наблюдаемого объёма" : "Observed value area"} {formatVetoPrice(area.low)}–{formatVetoPrice(area.high)}
            {" · "}{(area.coverage * 100).toFixed(1)}%</p>}
          <PriceRows rows={flow.profile} ru={ru} {...(area ? { poc: area.poc } : {})}/>
        </> : <div className="vc-chart-flow-footprint">{flow.footprint.map(bar => <div key={bar.start}>
            <h4>{time(bar.start)} · Δ {quantity(bar.delta)} · {bar.count}</h4>
            <PriceRows rows={bar.rows} ru={ru} />
          </div>)}</div>}
      </> : <p role="status">{ru ? "Ожидаем свежие подтверждённые исполнения." : "Awaiting recent verified executions."}</p>}
  </div>;
}
