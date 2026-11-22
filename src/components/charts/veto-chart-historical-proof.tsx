import { useState } from "react";
import { fetchCandles } from "@/data/market/market-intelligence";
import { buildChartHistoricalProof, HISTORICAL_PROOF_LIMIT } from "@/domain/chart-historical-proof";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";

type Proof = NonNullable<ReturnType<typeof buildChartHistoricalProof>>;
type Status = "idle" | "working" | "empty" | "error" | Proof;
const utc = (ms: number, locale: string) => new Intl.DateTimeFormat(locale, {
  month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
}).format(ms + 1);
const names = {
  ABSTAIN: ["Без сценария", "Abstained"],
  GAP: ["Пробел в свечах", "Candle gap"],
  EXPIRED: ["Истёк", "Expired"],
  INVALIDATED: ["Отменён", "Invalidated"],
  CONFIRMED: ["Подтверждён", "Confirmed"],
  CONFIRMED_THEN_INVALIDATED: ["Подтверждён, затем отменён", "Confirmed, then invalidated"],
} as const;

export function VetoChartHistoricalProof({ symbol, interval, closedAt, ru }: {
  symbol: string; interval: AutoChartInterval; closedAt: number; ru: boolean;
}) {
  const [status, setStatus] = useState<Status>("idle");
  const locale = ru ? "ru-RU" : "en-US";
  const pct = (value: number | null) => value === null ? "—" : new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2, style: "percent",
  }).format(value / 100);
  const study = typeof status === "object" ? status : null;

  async function run() {
    if (status === "working") return;
    setStatus("working");
    try {
      const rows = await fetchCandles(symbol, interval, HISTORICAL_PROOF_LIMIT, AbortSignal.timeout(9_000));
      const proof = buildChartHistoricalProof(rows, symbol, interval, closedAt + 1);
      setStatus(!proof || proof.lastClose !== closedAt ? "empty" : proof);
    } catch {
      setStatus("error");
    }
  }

  return <div className="vdc-track" data-chart-historical-proof>
    <div className="vdc-row">
      <b>{ru ? "Проверка сценариев на истории" : "Historical scenario proof"}</b>
      <button type="button" disabled={status === "working"} onClick={() => void run()}>
        {status === "working" ? (ru ? "Проверяем…" : "Checking…") : (ru ? "Проверить" : "Run study")}
      </button>
    </div>
    <p>{ru ? "Сценарий строится заново на каждой отсечке. Исход видит только 12 последующих закрытий." :
      "Each scenario is rebuilt at its own cutoff. Outcomes use the next 12 closed candles."}</p>
    {status === "empty" && <p role="status">{ru ? "Источник не вернул достаточную историю до исходной свечи." :
      "The source did not return enough history through the reference candle."}</p>}
    {status === "error" && <p role="status">{ru ? "История недоступна. Повторите запрос." : "History is unavailable. Try again."}</p>}
    {study && <>
      <small>{study.source} · {study.bars} {ru ? "закрытых свечей" : "closed candles"} · {
        utc(study.firstClose, locale)} – {utc(study.lastClose, locale)} UTC</small>
      {study.lastClose !== closedAt && <p role="status">{ru ? "Результат относится к предыдущей отсечке." : "This result uses an earlier cutoff."}</p>}
      <dl className="vdc-cases">{([
        [ru ? "Ранняя выборка" : "Earlier cohort", study.earlier],
        [ru ? "Поздняя выборка" : "Later cohort", study.later],
      ] as const).map(([label, sample]) => <div key={label}>
        <dt><b>{label}</b></dt>
        <dd>{sample.confirmed}/{sample.setups} {ru ? "подтверждено" : "confirmed"}</dd>
        <dd>{sample.checked} {ru ? "окон" : "windows"} · {sample.abstained} {ru ? "без сценария" : "abstained"} · {sample.gaps} {ru ? "с пропусками" : "with gaps"}</dd>
        <dd>{sample.invalidatedAfterConfirmation} {ru ? "отменено после подтверждения" : "invalidated after confirmation"}</dd>
        <dd>{ru ? "Медиана" : "Median"} MFE {pct(sample.medianMfe)} · MAE {pct(sample.medianMae)}</dd>
      </div>)}</dl>
      <details>
        <summary>{ru ? "Окна и исходы, UTC" : "Windows and outcomes, UTC"}</summary>
        <ul>{study.observations.map(row => <li key={row.origin}>
          {utc(row.origin, locale)} · {row.direction === "ABOVE" ? "↑ " : row.direction === "BELOW" ? "↓ " : ""}{names[row.outcome][ru ? 0 : 1]}
        </li>)}</ul>
      </details>
      <small>{ru ? "Фиксированные правила без подгонки. Доли описывают эту выборку. Доходность и вероятности не рассчитываются." :
        "Fixed rules with no tuning. Counts describe this sample. Performance and probabilities are not estimated."}</small>
    </>}
  </div>;
}
