import { ArrowUpRight, Check, Clock3, Copy, DatabaseZap, Fingerprint, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import type { VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import { projectDecisionPassport } from "@/domain/decision-evidence-passport";
import { useI18n } from "@/lib/i18n";
import "./decision-evidence-passport.css";

/**
 * An inspectable identity of the exact selected decision observation.
 * This component never fetches, reclassifies or authorizes a trade.
 * Historical/stale snapshots remain explicitly marked NOT CURRENT.
 */
export function DecisionEvidencePassport({
  snapshot,
  current,
  onInspectSources,
}: {
  snapshot: VetoLiveSnapshot;
  current: boolean;
  onInspectSources?: () => void;
}) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const passport = projectDecisionPassport(snapshot, current);
  const passportCurrent = passport.status === "CURRENT";
  const { observedUtc: observed, source, evidenceId: id, modelVersion: model } = passport;
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => setCopyStatus("idle"), [id]);
  const copyEvidenceId = async () => {
    // Read-only browser copy; never claim success if unavailable or rejected.
    if (!id || typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      setCopyStatus("failed");
      return;
    }
    try {
      await navigator.clipboard.writeText(id);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  };

  return (
    <details className="veto-evidence-passport" data-current={passportCurrent ? "true" : "false"}>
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
          {passportCurrent
            ? (ru ? "Решение актуально" : "Current decision")
            : passport.status === "HISTORICAL"
              ? (ru ? "Последняя запись · не LIVE" : "Last record · not live")
              : (ru ? "Нет подтверждённой записи" : "No verified record")}
        </span>
      </summary>
      <div className="veto-evidence-passport__body">
        <p className="veto-evidence-passport__caveat">
          {passportCurrent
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
            <dd title={id ?? undefined} className="veto-evidence-passport__id-value">
              <span>{id ?? (ru ? "Отсутствует" : "Unavailable")}</span>
              {id ? (
                <button
                  type="button"
                  className="veto-evidence-passport__copy"
                  onClick={() => { void copyEvidenceId(); }}
                  aria-label={ru ? "Копировать идентификатор доказательства" : "Copy evidence ID"}
                  title={ru ? "Копировать Evidence ID" : "Copy evidence ID"}
                >
                  {copyStatus === "copied" ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                </button>
              ) : null}
              <span className="veto-evidence-passport__copy-status" role="status" aria-live="polite">
                {copyStatus === "copied"
                  ? (ru ? "ID скопирован" : "ID copied")
                  : copyStatus === "failed"
                    ? (ru ? "Не удалось скопировать" : "Copy failed")
                    : ""}
              </span>
            </dd>
          </div>
          <div>
            <dt><ShieldCheck size={13} aria-hidden="true" /> {ru ? "Версия модели" : "Model version"}</dt>
            <dd title={model ?? undefined}>{model ?? "—"}</dd>
          </div>
        </dl>
        <nav className="veto-evidence-passport__links" aria-label={ru ? "Проверка доказательств" : "Evidence investigation"}>
          <a href="#veto-command-evidence" onClick={onInspectSources}>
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
