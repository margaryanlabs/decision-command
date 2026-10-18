import { Archive, CheckCircle2, Clock3, Database, Fingerprint, ShieldAlert } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import "./discovery-archive-panel.css";

type Receipt = {
  request_id: number;
  row_count: number;
  original_received_at: string;
  verified_at: string;
  payload_sha256: string;
  source_rows_retained: boolean;
};
function time(value: string, ru: boolean): string {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed)
    ? new Date(parsed).toLocaleString(ru ? "ru-RU" : "en-GB", {
        timeZone: "UTC", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
      }) + " UTC" : "—";
}
export function DiscoveryArchivePanel() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const receipts = usePublicEvidence<Receipt>(
    "/veto_discovery_sr_archive_receipts?select=request_id,row_count,original_received_at,verified_at,payload_sha256,source_rows_retained&order=verified_at.desc&limit=50",
    45_000,
  );
  const error = receipts.transport === "MISSING_ENV" || receipts.transport === "DEGRADED";
  const loading = receipts.transport === "CONNECTING";
  const valid = receipts.rows.filter(row => row.row_count >= 8 && row.source_rows_retained &&
    /^[0-9a-f]{64}$/.test(row.payload_sha256));
  return <section className="veto-archive" aria-label="VETO source archive">
    <header className="veto-archive__head"><div>
      <span className="veto-archive__eyebrow"><Archive size={15}/> VETO / RECEIPT ARCHIVE / 05</span>
      <h4>{ru ? "Архив научных наблюдений" : "Preserving research receipts"}</h4>
      <p>{ru
        ? "Полные копии исходных данных с контрольной суммой SHA-256 и отдельным журналом успешной сверки."
        : "Full-fidelity source copies with SHA-256 checksums and independently recorded copy-verification receipts."}</p>
    </div><span className="veto-archive__lock"><ShieldAlert size={15}/>
      {ru ? "ОРИГИНАЛЫ СОХРАНЕНЫ" : "SOURCE ROWS PRESERVED"}</span></header>
    <div className="veto-archive__facts">
      <div><small><CheckCircle2 size={13}/> {ru ? "ПРОВЕРЕННЫЕ КОПИИ" : "VERIFIED COPIES"}</small>
        <strong>{error || loading ? "—" : valid.length}</strong><span>{ru ? "Последние 50 записей" : "Last 50 receipts only"}</span></div>
      <div><small><Clock3 size={13}/> {ru ? "ПЕРЕХОД В АРХИВ" : "COLD COPY AGE"}</small>
        <strong>7 {ru ? "ДНЕЙ" : "DAYS"}</strong><span>{ru ? "Расписание: каждые 15 минут" : "Cron: every 15 minutes"}</span></div>
      <div><small><Database size={13}/> {ru ? "СПОСОБ" : "STORAGE MODE"}</small>
        <strong>SHA-256</strong><span>{ru ? "Полная неизменяемая копия" : "Immutable full source batch"}</span></div>
    </div>
    {loading ? <div className="veto-archive__notice" role="status">
      {ru ? "Загружаем подтверждения копий…" : "Loading verified archive receipts…"}
    </div> : error ? <div className="veto-archive__notice">
      {ru ? "Журнал копий недоступен." : "Archive receipts cannot be read."}
    </div> : valid.length ? <div className="veto-archive__receipts">
      <div className="veto-archive__receipts-label"><strong>{ru ? "КОНТРОЛЬНЫЕ СУММЫ" : "RECENT ARCHIVE CHECKSUMS"}</strong>
        <span>{ru ? "ТОЛЬКО ЧТЕНИЕ" : "READ-ONLY AUDIT"}</span></div>
      {valid.slice(0, 5).map(row => <div className="veto-archive__receipt" key={row.request_id}>
        <div><strong><Fingerprint size={14}/> HTTP #{row.request_id} · {row.row_count} {ru ? "котировок" : "ticks"}</strong>
          <small>{time(row.original_received_at, ru)} → {time(row.verified_at, ru)}</small></div>
        <div className="veto-archive__hash"><b>SHA-256 {row.payload_sha256.slice(0, 20)}…</b>
          <small><CheckCircle2 size={12}/> {ru ? "КОПИЯ СВЕРЕНА" : "COPY VERIFIED"}</small></div>
      </div>)}
    </div> : <div className="veto-archive__notice">
      {ru ? "Пока нет архивных копий." : "No verified archive copies yet."}
    </div>}
    <footer className="veto-archive__foot"><ShieldAlert size={15}/>
      {ru ? "Этап 1: только создание копии и сверка. Исходные наблюдения не удаляются. Объём базы пока не сокращается."
        : "Stage 1 is copy-only: no market source observations are deleted. This does not reduce database size yet."}</footer>
  </section>;
}
