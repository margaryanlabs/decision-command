import { useId, useMemo, useState } from "react";
import { ArrowUpRight, History } from "lucide-react";
import { accountHref } from "@/domain/veto-charts-account-route";
import type { PaperDockRun } from "@/domain/veto-charts-v129-paper-dock";
import { paperChangesSince } from "@/domain/veto-paper-changes";

const dayMs = 86_400_000;
const visibleCount = 4;

export function VetoPaperChanges({ runs, readAt, ru }: {
  runs: readonly PaperDockRun[];
  readAt: number;
  ru: boolean;
}) {
  const headingId = useId();
  const [days, setDays] = useState<1 | 7>(1);
  const start = readAt - days * dayMs;
  const changes = useMemo(() => paperChangesSince(runs, start, readAt), [runs, start, readAt]);
  const formatter = useMemo(() => new Intl.DateTimeFormat(ru ? "ru-RU" : "en-GB", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  }), [ru]);
  const hasRecords = runs.some(run => run.activity?.ticks.length || run.activity?.fills.length);

  return <section className="ve-paper-changes" aria-labelledby={headingId} data-veto-paper-changes>
    <div className="ve-changes-heading">
      <h3 id={headingId}><History size={17} aria-hidden="true"/>{ru ? "Что изменилось в Paper?" : "What changed in Paper?"}</h3>
      <div className="vi-mode vi-mode-inline" role="group" aria-label={ru ? "Период сравнения" : "Comparison window"}>
        <button className="vi-action" type="button" aria-pressed={days === 1} onClick={() => setDays(1)}>
          {ru ? "24 ч" : "24 h"}
        </button>
        <button className="vi-action" type="button" aria-pressed={days === 7} onClick={() => setDays(7)}>
          {ru ? "7 дней" : "7 days"}
        </button>
      </div>
    </div>
    <p className="ve-changes-window">
      <time dateTime={new Date(start).toISOString()}>{formatter.format(start)}</time>
      {" – "}
      <time dateTime={new Date(readAt).toISOString()}>{formatter.format(readAt)}</time>
      {" UTC · "}{ru ? "Недавние записи журнала Paper" : "Recent Paper ledger records"}
    </p>
    {changes.length ? <ul role="list" className="ve-changes-list">
      {changes.slice(0, visibleCount).map(event => <li key={event.key}>
        <a href={accountHref("bots", event.runId)}>
          <span>
            <strong>{event.symbol} · {event.strategy}</strong>
            <span>{event.kind === "decision"
              ? event.from + " → " + event.to
              : event.action === "BUY" ? (ru ? "Виртуальная покупка" : "Simulated buy")
              : (ru ? "Виртуальное закрытие" : "Simulated close")}</span>
          </span>
          <time dateTime={new Date(event.recordedAt).toISOString()}>{formatter.format(event.recordedAt)} UTC</time>
          <ArrowUpRight size={15} aria-hidden="true"/>
        </a>
      </li>)}
    </ul> : <p className="ve-changes-empty">
      {hasRecords
        ? (ru ? "В доступной истории за этот период нет изменений решений и виртуальных исполнений."
          : "The available records show no decision changes or simulated fills in this window.")
        : (ru ? "Здесь появятся изменения решений и виртуальные исполнения после записи наблюдений Paper."
          : "Decision changes and simulated fills will appear here once Paper records observations.")}
    </p>}
    {changes.length > visibleCount && <a className="vi-action ve-changes-journal" href={accountHref("journal")}>
      {ru ? "Открыть журнал Paper" : "Open Paper journal"} <ArrowUpRight size={15} aria-hidden="true"/>
    </a>}
  </section>;
}
