import { createContext, useState } from "react";
import { askChartEvidence, type EvidenceReply } from "@/domain/chart-analyst-tools";
import { chartSliceKey } from "@/domain/chart-intelligence";
import {
  ChartNoAxesCombined,
  ChevronRight,
  Crosshair,
  Check,
  ArrowDownRight,
  ArrowUpRight,
  Minus,
} from "lucide-react";
import type { ChartContext } from "@/domain/chart-intelligence";
import { formatVetoPrice as price } from "@/domain/veto-price-format";

type Props = { context: ChartContext; ru: boolean; onSelect: (id: string) => void };
const utc = (stamp: number) =>
  new Date(stamp).toISOString().slice(5, 16).replace("T", " ") + " UTC";

export function MarketTrace({ context, ru, onSelect }: Props) {
  const { result, objects } = context;
  const rows = result.rows.slice(-21);
  const last = rows.at(-1);
  if (
    !last ||
    result.status !== "READY" ||
    last.closeTime !== result.lastCloseTime ||
    rows.length < 21
  )
    return null;
  const delta = result.regimeReturn20BarsPct;
  const max = Math.max(...rows.map((b) => b.high)),
    min = Math.min(...rows.map((b) => b.low));
  const top = Math.max(...rows.map((b) => b.volume));
  const candles = rows.map((bar, index) => ({
    x: 5 + index * 14.5,
    y: max > min ? 4 + (42 * (max - bar.close)) / (max - min) : 25,
    v: top > 0 ? (13 * bar.volume) / top : 0,
    up: bar.close >= bar.open,
  }));
  const end = candles.at(-1)!;
  const swings = objects
    .filter((o) => o.kind === "swing" && o.state === "CONFIRMED" && o.confirmedAt <= last.closeTime)
    .sort((a, b) => a.confirmedAt - b.confirmedAt)
    .slice(-5);
  const tone = delta == null || !delta ? "neutral" : delta > 0 ? "up" : "down";
  const Icon = tone === "up" ? ArrowUpRight : tone === "down" ? ArrowDownRight : Minus;
  return (
    <section className="vt-trace" data-direction={tone}>
      <header>
        <span>{ru ? "Изменение за 20 свечей" : "20-bar change"}</span>
        <b>
          <Icon size={17} />
          {delta == null ? "—" : (delta > 0 ? "+" : "") + delta.toFixed(2) + "%"}
        </b>
      </header>
      <svg
        role="img"
        aria-label={
          (ru ? "Закрытия и объём" : "Closes and volume") +
          " · " +
          utc(rows[0]!.closeTime) +
          " – " +
          utc(last.closeTime)
        }
        viewBox="0 0 300 70"
        preserveAspectRatio="none"
      >
        <path d="M0 25H300" stroke="var(--vt-line)" strokeDasharray="3 4" />
        <polyline
          points={candles.map((p) => p.x + "," + p.y).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={end.x} cy={end.y} r="3" fill="currentColor" />
        {candles.map(({ x, v, up }) => (
          <rect
            key={x}
            x={x - 4}
            y={68 - v}
            width="8"
            height={v}
            fill={up ? "var(--vt-up)" : "var(--vt-down)"}
            opacity=".62"
          />
        ))}
      </svg>
      <footer>
        <span>
          {ru ? "Мин." : "Low"} <b>{price(min)}</b>
        </span>
        <span>
          {ru ? "Макс." : "High"} <b>{price(max)}</b>
        </span>
      </footer>
      {swings.length > 0 && (
        <>
          <h4>
            <ChartNoAxesCombined size={15} />
            {ru ? "Подтверждённые экстремумы" : "Confirmed pivots"}
          </h4>
          <div className="vt-pivots">
            {swings.map((o) => (
              <button
                key={o.id}
                type="button"
                data-pivot={o.side}
                onClick={() => onSelect(o.id)}
                title={o.label + " · " + price(o.price) + " · " + utc(o.confirmedAt)}
                aria-label={o.label + " · " + price(o.price) + " · " + utc(o.confirmedAt)}
              >
                {o.label}
                <small>{price(o.price)}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export function MarketTape({ context, ru, onSelect, source }: Props & { source: string }) {
  const [filter, setFilter] = useState<"all" | "bar" | "event">("all");
  const { result } = context;
  const last = result.lastCloseTime;
  if (context.replaying || !last || !result.rows.length || result.status !== "READY") return null;
  const rows = result.rows.slice(-24);
  const events = context.objects.filter(
    (o) =>
      o.kind === "structure_event" && o.confirmedAt >= rows[0]!.closeTime && o.confirmedAt <= last,
  );
  return (
    <section className="vt-tape">
      <h4>
        {ru ? "Лента закрытий" : "Closing tape"}{" "}
        <small>
          {source} · {context.symbol} · {context.interval.toUpperCase()}
        </small>
      </h4>
      <div role="group" aria-label={ru ? "Фильтр событий" : "Filter observations"}>
        {(["all", "bar", "event"] as const).map((k, i) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {(ru ? ["Все", "Свечи", "Структура"] : ["All", "Bars", "Structure"])[i]}
          </button>
        ))}
      </div>
      {filter === "event" && !events.length && (
        <p>
          {ru ? "За 24 свечи событий структуры нет." : "No structure events in the last 24 bars."}
        </p>
      )}
      {rows.reverse().map((bar) => (
        <div key={bar.closeTime}>
          {filter !== "bar" &&
            events
              .filter((o) => o.confirmedAt === bar.closeTime)
              .map((o) => (
                <button
                  className="vt-event"
                  key={o.id}
                  type="button"
                  onClick={() => onSelect(o.id)}
                >
                  <span>
                    {o.label.replaceAll("_", " ")} · {price(o.price)}
                    <small>
                      {utc(o.confirmedAt)} · {o.source}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
          {filter !== "event" && (
            <div className="vt-print">
              <span>
                {utc(bar.closeTime)}
                <small>
                  {ru ? "Объём" : "Volume"} {price(bar.volume)}
                </small>
              </span>
              <b>{price(bar.close)}</b>
              <span data-direction={bar.close >= bar.open ? "up" : "down"}>
                {bar.open > 0 ? ((bar.close / bar.open - 1) * 100).toFixed(2) + "%" : "—"}
              </span>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

export function DecisionPath({
  ru,
  observing,
  hasCase,
  hasEvidence,
  outcome,
}: {
  ru: boolean;
  observing: boolean;
  hasCase: boolean;
  hasEvidence: boolean;
  outcome: string | undefined;
}) {
  const stages = ru
    ? ["Гипотеза", "Данные", "Условия", "Контроль", "Итог"]
    : ["Thesis", "Evidence", "Criteria", "Tracking", "Outcome"];
  const available = [hasCase, hasEvidence, hasCase, observing, !!outcome];
  return (
    <div className="vt-decision-path" aria-label={ru ? "Этапы решения" : "Decision stages"}>
      {stages.map((stage, i) => (
        <span key={stage} data-observed={available[i]}>
          <i>{available[i] ? <Check size={13} /> : i === 4 ? <Crosshair size={12} /> : i + 1}</i>
          {stage}
        </span>
      ))}
    </div>
  );
}

export const ComparisonDock = createContext<{
  target: HTMLElement | null;
  owner: string;
  ask: boolean;
} | null>(null);

// A frozen observation and a comparison chart share the existing read-only
// evidence tools. Their replies must never drive the primary chart executor.
export function EvidenceQuestions({
  context,
  ru,
  source,
}: {
  context: ChartContext;
  ru: boolean;
  source: string;
}) {
  const [draft, edit] = useState("");
  const [log, setLog] = useState<{ question: string; reply: EvidenceReply; slice: string }[]>([]);
  const slice = chartSliceKey(context);
  return (
    <div className="vt-observation">
      <form
        className="v10-composer"
        onSubmit={(e) => {
          e.preventDefault();
          const question = draft.trim();
          if (!question) return;
          const reply = askChartEvidence(question, context, ru, null, Date.now());
          setLog((old) => [{ question, reply, slice }, ...old.slice(0, 5)]);
          edit("");
        }}
      >
        <input
          value={draft}
          maxLength={350}
          onChange={(e) => edit(e.target.value)}
          aria-label={ru ? "Вопрос к срезу" : "Ask about snapshot"}
          placeholder={ru ? "Спросить о срезе…" : "Ask about this snapshot…"}
        />
        <button type="submit" disabled={!draft.trim()} aria-label={ru ? "Отправить" : "Send"}>
          <ArrowUpRight size={18} />
        </button>
      </form>
      <small>
        {ru
          ? "Анализ закрытых свечей. Управление графиком отключено."
          : "Closed bars only. Chart actions are disabled."}
      </small>
      <div aria-live="polite">
        {log
          .filter((item) => item.slice === slice)
          .map(({ question, reply }, i) => (
            <article key={i}>
              <small>
                {source} · {reply.snapshot.symbol} · {reply.snapshot.interval.toUpperCase()} ·{" "}
                {utc(reply.snapshot.asOf)}
              </small>
              <p>{question}</p>
              <strong>{reply.conclusion}</strong>
              {reply.evidence.map((line, index) => (
                <p key={index}>{line}</p>
              ))}
              <small>{reply.limitations}</small>
            </article>
          ))}
      </div>
    </div>
  );
}
