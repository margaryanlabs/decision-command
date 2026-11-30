import { useState } from "react";
import type { PaperDockRun } from "@/domain/veto-charts-v129-paper-dock";
import { paperRiskScenario } from "@/domain/veto-paper-risk-scenario";
import { accountHref } from "@/domain/veto-charts-account-route";
import { paperRiskAttention } from "@/domain/veto-pcc-risk-attention";

export function VetoPaperRiskSnapshot({ runs, now, ru }: {
  runs: readonly PaperDockRun[]; now: number; ru: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [shock, setShock] = useState("-5");
  const attention=paperRiskAttention(runs,now);
  const run = runs.find(item => item.id === selected) ?? runs[0];
  if (!run) return null;
  const scenario = paperRiskScenario(run, shock.trim() ? Number(shock) : NaN, now);
  const currency = new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: 2,
  });
  const unavailable = ru ? "Недостаточно данных" : "Insufficient data";
  const position = scenario?.exposure == null ? unavailable : currency.format(scenario.exposure);
  const change = scenario?.pnl == null ? unavailable : currency.format(scenario.pnl);
  const drawdown = scenario?.drawdown == null ? unavailable : scenario.drawdown.toFixed(2) + "%";
  const observedAt = scenario?.at == null ? null : new Date(scenario.at).toISOString();
  return <div className="vi-panel ve-asset-context" data-paper-risk-snapshot>
    <div className="pcc-brief-metrics" data-pcc-paper-attention>
      <div><small>{ru?"Остановлены по риску":"Risk halted"}</small><strong>{attention.halted}</strong></div>
      <div><small>{ru?"Нет свежего наблюдения":"Running · stale"}</small><strong>{attention.stale}</strong></div>
      <div><small>{ru?"Открытые позиции без цены":"Open positions without mark"}</small><strong>{attention.unpriced}</strong></div>
    </div>
    <p>{ru?"Только виртуальные запуски. Нулевые счётчики не подтверждают безопасность реального портфеля.":"Paper runs only. Zero counts do not establish real portfolio safety."}</p>
    <label>{ru ? "Paper-запуск" : "Paper run"}{" "}
      <select value={run.id} onChange={event => setSelected(event.target.value)}>
        {runs.map(item => <option value={item.id} key={item.id}>
          {item.symbol + " · " + item.strategy + " · " +
            (item.last_observed_at?.slice(0, 16).replace("T", " ") ?? "—")}
        </option>)}
      </select>
    </label>
    {observedAt && <p>
      {ru ? "Последняя оценка журнала" : "Last recorded ledger mark"}{" "}
      <time dateTime={observedAt}>{observedAt.slice(0, 16).replace("T", " ")} UTC</time>
    </p>}
    {scenario?.at!=null&&now-scenario.at>=160000&&<p role="status">{ru?"Историческая оценка — не текущая экспозиция.":"Historical mark — not current exposure."}</p>}
    <dl>
      <div><dt>{ru ? "Виртуальный номинал" : "Simulated exposure"}</dt><dd>{position}</dd></div>
      <div><dt>{ru ? "Просадка от максимума" : "Drawdown from high water"}</dt><dd>{drawdown}</dd></div>
    </dl>
    {run.status === "RISK_HALTED" && <p>
      {ru ? "Запуск остановлен по риску." : "Risk controls halted this run."}
      {run.last_reason && <> {run.last_reason}</>}
    </p>}
    <h4>{ru ? "Гипотетический сценарий" : "Hypothetical scenario"}</h4>
    <label>{ru ? "Изменение цены, %" : "Price change, %"}{" "}
      <input type="number" min="-100" max="500" step="any" inputMode="decimal"
        value={shock} onChange={event => setShock(event.target.value)}/>
    </label>
    <p>{ru ? "Изменение виртуального PnL" : "Change in simulated PnL"} · <strong>{change}</strong></p>
    <small>{ru
      ? "Номинал × изменение цены. Объём позиции постоянный. Издержки, стопы и изменение маржи в расчёт не входят."
      : "Exposure × price change. Position size stays fixed. The calculation excludes costs, stops and margin changes."}</small>
    <div className="vi-actions">
      <a className="vi-action" href={accountHref("bots", run.id)}>{ru ? "Открыть запуск" : "Open Paper run"}</a>
    </div>
  </div>;
}
