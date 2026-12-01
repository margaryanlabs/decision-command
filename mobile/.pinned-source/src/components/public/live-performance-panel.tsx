import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, BarChart3, Clock3, Database, FlaskConical, History, Scale, ShieldCheck } from "lucide-react";
import { usePublicProofOfIntelligence } from "@/data/intelligence/use-public-proof-of-intelligence";
import { PROOF_HORIZONS, type ProofHorizon, type ProofStatus, type BaselineKind } from "@/domain/public-proof-of-intelligence";
import { useI18n } from "@/lib/i18n";
import "./live-performance-panel.css";

function statusLabel(status: ProofStatus, ru: boolean) {
  return status === "CURRENT" ? (ru ? "СВЕЖИЙ ОТЧЁТ" : "RECENT REPORT")
    : status === "ARCHIVE" ? (ru ? "АРХИВНЫЙ ОТЧЁТ" : "ARCHIVED REPORT")
    : (ru ? "ОТЧЁТ НЕДОСТУПЕН" : "REPORT UNAVAILABLE");
}
function observedAt(value: string | null, ru: boolean) {
  return value ? new Date(value).toLocaleString(ru ? "ru-RU" : "en-US", {
    dateStyle: "short", timeStyle: "short", timeZone: "UTC",
  }) + " UTC" : "—";
}
function formatBps(n: number) {
  return (n > 0 ? "+" : "") + n.toFixed(2) + " bps";
}
const BENCHMARKS: Record<BaselineKind, [string,string]> = {
  veto: ["VETO selected", "VETO: выбранное решение"],
  long: ["Always Long", "Всегда Long"],
  short: ["Always Short", "Всегда Short"],
  wait: ["Always Wait", "Всегда Wait"],
};
type Props = { symbol: string };

export function LivePerformancePanel({ symbol }: Props) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { quality, edge, traces, transports } = usePublicProofOfIntelligence(symbol);
  const [horizon, setHorizon] = useState<ProofHorizon>("1h");
  const cohort = quality.horizons.find((item) => item.horizon === horizon);
  const max = Math.max(1, ...(cohort?.rows.map((item) => Math.abs(item.value)) ?? []));
  const recent = traces.filter((item) => Date.parse(item.at) <= Date.now() + 60_000).slice(0, 5);
  const sourceBacked = quality.status !== "UNAVAILABLE" || edge.status !== "UNAVAILABLE";

  return (
    <section className="veto-live-performance" id="live-performance" aria-labelledby="live-performance-title">
      <header className="veto-live-performance__head">
        <div>
          <span className="veto-live-performance__kicker"><BarChart3 size={15} aria-hidden="true" /> 02 / VETO PUBLIC PERFORMANCE EVIDENCE</span>
          <h2 id="live-performance-title">{ru ? "Мы показываем не только решения. Мы проверяем их." : "A decision is only the beginning. Verify its evidence."}</h2>
          <p>{ru
            ? "Действительные опубликованные наблюдения, контрольные стратегии и архив решений. Без нарисованного win rate, обещаний доходности и смешивания бумажных сделок с реальными."
            : "Published observations, fixed baselines and immutable decision history. No invented win rates, promised returns or paper-trading P&L presented as real money."}</p>
        </div>
        <Link to="/proof">{ru ? "Полный научный отчёт" : "Complete evidence report"} <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </header>

      <div className="veto-live-performance__stats">
        <div className="veto-live-performance__stat">
          <span><Database size={15} aria-hidden="true" /> {ru ? "ЗАМКНУТЫЕ НАБЛЮДЕНИЯ" : "CLOSED-LOOP OBSERVATIONS"}</span>
          <strong>{quality.closedLoopCount === null ? "—" : quality.closedLoopCount.toLocaleString(ru ? "ru-RU" : "en-US")}</strong>
          <small>{ru ? "Пересекающиеся наблюдения, не отдельные сделки" : "Overlapping observations, not individual trades"}</small>
        </div>
        <div className="veto-live-performance__stat">
          <span><ShieldCheck size={15} aria-hidden="true" /> {ru ? "КАЧЕСТВО ДОКАЗАТЕЛЬСТВ" : "EVIDENCE STATUS"}</span>
          <strong className="veto-live-performance__status" data-proof-status={quality.status}>{statusLabel(quality.status,ru)}</strong>
          <small>{quality.status === "UNAVAILABLE"
            ? (ru ? "Проверяем доступность отчёта" : "Waiting for an auditable report")
            : (ru ? "Дата отчёта: " : "Report time: ") + observedAt(quality.asOf, ru)}</small>
        </div>
        <div className="veto-live-performance__stat">
          <span><FlaskConical size={15} aria-hidden="true" /> {ru ? "ЗАЯВЛЕННЫЙ СТАТУС МОДЕЛИ" : "REPORTED MODEL VERDICT"}</span>
          <strong className="veto-live-performance__status">{edge.status === "UNAVAILABLE" ? "—" : edge.verdict}</strong>
          <small>{edge.status === "UNAVAILABLE"
            ? (ru ? "Новый отчёт не опубликован" : "No eligible model report")
            : (ru ? "По данным источника · " : "As reported by source · ") + observedAt(edge.asOf, ru)}</small>
        </div>
      </div>

      <div className="veto-live-performance__body">
        <article className="veto-live-performance__compare">
          <div className="veto-live-performance__subhead">
            <span><Scale size={17} aria-hidden="true" /> {ru ? "СРАВНЕНИЕ С КОНТРОЛЬНЫМИ СТРАТЕГИЯМИ" : "FIXED BASELINE COMPARISON"}</span>
            <span className="veto-live-performance__tag" data-proof-status={quality.status}>{statusLabel(quality.status, ru)}</span>
          </div>
          <div className="veto-live-performance__horizons" role="group" aria-label={ru ? "Горизонт наблюдений" : "Observed horizon"}>
            {PROOF_HORIZONS.filter((item) => item !== "ALL").map((item) => (
              <button type="button" key={item} aria-pressed={horizon === item}
                data-active={horizon === item} onClick={() => setHorizon(item)}>{item}</button>
            ))}
          </div>
          {cohort && quality.status !== "UNAVAILABLE" ? (
            <div className="veto-live-performance__comparison">
              <p>{ru ? "Описательное среднее изменение после издержек, базисные пункты." : "Descriptive net basis points after modeled costs."} <strong>N = {cohort.sampleCount.toLocaleString()}</strong></p>
              {cohort.rows.map((row) => (
                <div className="veto-live-performance__row" key={row.id}>
                  <span>{BENCHMARKS[row.id][ru ? 1 : 0]}</span>
                  <div className="veto-live-performance__track" aria-hidden="true">
                    <i className="veto-live-performance__zero" />
                    <i className="veto-live-performance__bar"
                      data-sign={row.value < 0 ? "negative" : "positive"}
                      data-featured={row.id === "veto"}
                      style={{
                        left: row.value < 0 ? (50 - (Math.abs(row.value) / max) * 46) + "%" : "50%",
                        width: ((Math.abs(row.value) / max) * 46) + "%",
                      }} />
                  </div>
                  <strong>{formatBps(row.value)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <div className="veto-live-performance__missing">
              <Database size={20} aria-hidden="true" />
              <strong>{ru ? "Для этого горизонта нет проверенного сравнения" : "No verified baseline for this horizon"}</strong>
              <p>{ru ? "Мы не подставляем демонстрационные данные. Выберите другой горизонт или проверьте отчёт." : "No sample numbers are invented. Select another horizon or inspect the full report."}</p>
            </div>
          )}
          <p className="veto-live-performance__warning">{ru
            ? "Горизонты перекрываются. Базисные пункты — не доходность реальной стратегии и не доказательство прибыльности портфеля."
            : "Evaluation windows overlap. Basis points here are not real strategy returns or evidence of executable portfolio profitability."}</p>
        </article>

        <article className="veto-live-performance__history">
          <div className="veto-live-performance__subhead">
            <span><History size={17} aria-hidden="true" /> {symbol} / {ru ? "ЗАПИСАННЫЕ РЕШЕНИЯ" : "RECORDED DECISIONS"}</span>
            <span className="veto-live-performance__tag">{transports.history}</span>
          </div>
          <p>{ru ? "Последние доступные публичные записи. Это решения, а не завершённые сделки." : "Latest available public records. These are decisions, not executed trades."}</p>
          {recent.length ? (
            <div className="veto-live-performance__events">
              {recent.map((item) => (
                <Link key={item.slug} to="/live/$proofSlug" params={{proofSlug:item.slug}}>
                  <span><Clock3 size={13} aria-hidden="true" /> {observedAt(item.at, ru)}</span>
                  <strong data-decision={item.decision}>{item.decision.replace("ENTER_","ENTER ")}</strong>
                  <small>{item.explanation.replaceAll("_"," ")}</small>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="veto-live-performance__missing">
              <Database size={20} aria-hidden="true" />
              <strong>{ru ? "Публичные записи пока недоступны" : "No public records currently available"}</strong>
              <p>{ru ? "Проверьте статус источника — пустой список не означает отсутствие всех решений в истории." : "Check source status. An empty feed does not establish that no past decisions exist."}</p>
            </div>
          )}
          <Link className="veto-live-performance__all-link" to="/proof">
            {ru ? "Изучить полную историю и ограничения" : "Inspect full history and limitations"} <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </article>
      </div>

      <footer className="veto-live-performance__footer">
        <div><ShieldCheck size={15} aria-hidden="true" />
          {ru ? "Источник: существующие публичные отчёты VETO. Никакие результаты не рассчитаны из вымышленных сделок." :
            "Source: existing VETO public evidence. No simulated executions are represented as observed results."}
        </div>
        <span>{sourceBacked ? (ru ? "ОТЧЁТЫ ПОЛУЧЕНЫ" : "SOURCE REPORTS RECEIVED") : (ru ? "ИСТОЧНИКИ НЕДОСТУПНЫ" : "SOURCES UNAVAILABLE")}</span>
      </footer>
    </section>
  );
}
