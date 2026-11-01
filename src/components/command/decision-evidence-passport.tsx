import { ArrowUpRight, Clock3, DatabaseZap, Fingerprint, ShieldCheck } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";
import "./decision-evidence-passport.css";

function utcTime(value: number): string | null {
  if (!Number.isFinite(value) || value <= 0 || value > 8.64e15) return null;
  const iso = new Date(value).toISOString();
  return iso.replace("T", " ").replace(".000Z", " UTC").replace("Z", " UTC");
}

/**
 * An inspectable identity of the exact selected decision observation.
 * This component never fetches, reclassifies or authorizes a trade.
 * Historical/stale snapshots remain explicitly marked NOT CURRENT.
 */
export function DecisionEvidencePassport({
  snapshot,
  current,
}: {
  snapshot: VetoLiveSnapshot;
  current: boolean;
}) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const observed = utcTime(snapshot.updatedAt);
  const source = snapshot.decision.source === "NONE"
    ? null
    : snapshot.decision.source;
  const id = snapshot.decision.evidenceId || null;
  const model = snapshot.modelVersion || null;

  return (
    <details className="veto-evidence-passport" data-current={current ? "true" : "false"}>
      <summary className="veto-evidence-passport__summary">
        <span className="veto-evidence-passport__identity">
          <Fingerprint size={16} aria-hidden="true" />
          <span>
            <strong>{ru ? "Паспорт доказательств" : "Evidence passport"}</strong>
            <small>{ru ? "Источник · наблюдение · идентификатор" : "Source · observation · identifier"}</small>
          </span>
        </span>
        <span className="veto-evidence-passport__status" role="status">
          <span className="veto-evidence-passport__dot" aria-hidden="true" />
          {current
            ? (ru ? "Решение актуально" : "Current decision")
            : observed
              ? (ru ? "Последняя запись · не LIVE" : "Last record · not live")
              : (ru ? "Нет подтверждённой записи" : "No verified record")}
        </span>
      </summary>
      <div className="veto-evidence-passport__body">
        <p className="veto-evidence-passport__caveat">
          {current
            ? (ru
              ? "Данные относятся только к выбранному активу. Подтверждённое рыночное решение не даёт разрешения на исполнение сделки."
              : "Evidence applies only to the selected asset. A current market verdict does not grant execution authority.")
            : (ru
              ? "Это исторический или недоступный контекст, а не действующий сигнал. До восстановления свежих данных торгового допуска нет."
              : "This is historical or unavailable context, not a live signal. No trading admission is shown without current evidence.")}
        </p>
        <dl className="veto-evidence-passport__fields">
          <div>
            <dt><DatabaseZap size={13} aria-hidden="true" /> {ru ? "Источник решения" : "Decision source"}</dt>
            <dd>{source ?? (ru ? "Не подтверждён" : "Unverified")}</dd>
          </div>
          <div>
            <dt><Clock3 size={13} aria-hidden="true" /> {ru ? "Записано (UTC)" : "Observed (UTC)"}</dt>
            <dd>{observed ?? "—"}</dd>
          </div>
          <div>
            <dt><Fingerprint size={13} aria-hidden="true" /> Evidence ID</dt>
            <dd title={id ?? undefined}>{id ?? (ru ? "Отсутствует" : "Unavailable")}</dd>
          </div>
          <div>
            <dt><ShieldCheck size={13} aria-hidden="true" /> {ru ? "Версия модели" : "Model version"}</dt>
            <dd title={model ?? undefined}>{model ?? "—"}</dd>
          </div>
        </dl>
        <nav className="veto-evidence-passport__links" aria-label={ru ? "Проверка доказательств" : "Evidence investigation"}>
          <a href="#veto-command-evidence">
            {ru ? "Проверить источники" : "Inspect sources"} <ArrowUpRight size={13} aria-hidden="true" />
          </a>
          <Link to="/runtime">
            {ru ? "Состояние системы" : "System health"} <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
          <Link to="/gods-eye">
            {ru ? "Комната доказательств" : "Evidence room"} <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        </nav>
      </div>
    </details>
  );
}
