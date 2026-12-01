import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowRight, BookOpen, Clock3, DatabaseZap, Radio, ShieldCheck } from "lucide-react";
import { useDataHealth } from "@/data/intelligence/use-data-health";
import { useI18n } from "@/lib/i18n";

type WireTopic = "DATA" | "RESEARCH" | "INFRASTRUCTURE" | "MACRO" | "RISK";
type WireStatus = "OBSERVED_SNAPSHOT" | "REVIEWED_ANALYSIS";
type WireEntry = {
  id: string;
  topic: WireTopic;
  status: WireStatus;
  asOf: string;
  titleRu: string;
  titleEn: string;
  bodyRu: string;
  bodyEn: string;
  sourceLabel: string;
  sourcePath: string;
};
type WireManifest = {
  schemaVersion: number;
  channel: string;
  policy: string;
  generatedAt: string;
  entries: WireEntry[];
};
const SAFE_PATHS = new Set(["/data", "/research-terminal", "/frontier", "/proof", "/markets", "/live", "/research-health"]);
const TOPICS = new Set<WireTopic>(["DATA", "RESEARCH", "INFRASTRUCTURE", "MACRO", "RISK"]);
const STATUSES = new Set<WireStatus>(["OBSERVED_SNAPSHOT", "REVIEWED_ANALYSIS"]);

function parseWire(payload: unknown): WireManifest {
  if (!payload || typeof payload !== "object") throw new Error("Editorial wire unavailable");
  const wire = payload as Partial<WireManifest>;
  if (wire.schemaVersion !== 1 || !Array.isArray(wire.entries)) throw new Error("Invalid editorial manifest");
  const entries = wire.entries.filter((entry): entry is WireEntry => {
    if (!entry || typeof entry !== "object") return false;
    return typeof entry.id === "string" && entry.id.length <= 80
      && TOPICS.has(entry.topic) && STATUSES.has(entry.status)
      && typeof entry.titleRu === "string" && typeof entry.titleEn === "string"
      && typeof entry.bodyRu === "string" && typeof entry.bodyEn === "string"
      && typeof entry.sourceLabel === "string" && SAFE_PATHS.has(entry.sourcePath)
      && typeof entry.asOf === "string" && Number.isFinite(Date.parse(entry.asOf));
  });
  return { schemaVersion: 1, channel: "VETO INTELLIGENCE WIRE", policy: "SOURCE_BACKED_EDITORIAL_ONLY", generatedAt: String(wire.generatedAt ?? ""), entries };
}

function sourceTime(value: string, ru: boolean) {
  if (!Number.isFinite(Date.parse(value))) return "—";
  return new Date(value).toLocaleString(ru ? "ru-RU" : "en-US", {
    timeZone: "UTC", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  }) + " UTC";
}

/**
 * Editorial reporting is NOT the VETO decision engine.
 * Manuscripts are versioned on GitHub; health comes from independent public read models.
 * Neither source can mint BUY/SELL, outcomes, simulated fills or 'LIVE' without fresh evidence.
 */
export function VetoIntelligenceWire({ compact = false }: { compact?: boolean }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const wire = useQuery({
    queryKey: ["veto-intelligence-wire", 1],
    queryFn: async ({ signal }) => {
      const response = await fetch("/intelligence/veto-editorial-wire.json", { signal, cache: "no-cache" });
      if (!response.ok) throw new Error("Editorial channel unavailable");
      return parseWire(await response.json());
    },
    retry: false,
    staleTime: 300_000,
  });
  const health = useDataHealth();
  const connected = health.transport === "LIVE";
  const liveCount = connected ? health.rows.filter((row) => row.effectiveStatus === "LIVE").length : null;
  const totalCount = connected ? health.rows.length : null;
  const failedDatasets = connected ? health.datasets.filter((item) => item.status !== "LIVE") : [];
  const visible = [...(wire.data?.entries ?? [])]
    .filter((entry) => Date.parse(entry.asOf) <= Date.now() + 60_000)
    .sort((a, b) => Date.parse(b.asOf) - Date.parse(a.asOf))
    .slice(0, compact ? 3 : 30);
  return <section className="my-9 overflow-hidden rounded-[1.5rem] border border-white/[.11] bg-[radial-gradient(ellipse_at_88%_0%,rgba(241,95,76,.13),transparent_42%),#0a0d11] text-white" aria-label="VETO Intelligence Wire">
    <div className="border-b border-white/[.09] px-5 py-6 sm:px-7 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.2em] text-[#ff9d87]"><Radio size={15} /> VETO / INTELLIGENCE WIRE</div>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-[10px] font-bold tracking-[.06em] text-white/65"><ShieldCheck size={13} /> {ru ? "Источники · время · ограничения" : "Sources · time · limitations"}</span>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_auto] lg:items-end">
        <div><h2 className="max-w-3xl text-[clamp(1.75rem,3.2vw,3rem)] font-semibold leading-[1.08] tracking-[-.055em]">{ru ? "Пульс платформы. Без нарисованных сигналов." : "Platform intelligence. No invented signals."}</h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-white/55">{ru ? "Оперативное состояние источников и проверенные аналитические заметки. Если поток отсутствует — показываем проблему, а не подставные цены, сделки или прогнозы." : "Observed source health and source-backed editorial briefings. Missing feeds remain visible as missing — never synthetic quotes, trades or predictions."}</p>
        </div>
        {compact ? <Link to="/intelligence-wire" className="inline-flex items-center gap-2 self-start rounded-xl bg-[#f17d6a] px-4 py-3 text-xs font-bold text-[#160705] transition hover:bg-[#ffa08c]">{ru ? "Открыть канал" : "Open intelligence wire"}<ArrowRight size={16}/></Link> : null}
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[.10] bg-white/[.035] p-4"><div className="flex items-center gap-2 text-[10px] tracking-[.1em] text-white/55"><Activity size={14}/> {ru ? "ЗДОРОВЬЕ ПОТОКОВ" : "SOURCE HEALTH"}</div>
          <div className="mt-3 text-2xl font-semibold">{connected ? `${liveCount} / ${totalCount}` : "—"}</div><div className="mt-1 text-xs text-white/45">{connected ? (ru ? "Строк с актуальным статусом LIVE" : "Rows verified LIVE now") : (ru ? "Не удалось прочитать: " : "Read failed: ") + (health.error ?? health.transport)}</div></div>
        <div className="rounded-xl border border-white/[.10] bg-white/[.035] p-4"><div className="flex items-center gap-2 text-[10px] tracking-[.1em] text-white/55"><DatabaseZap size={14}/> {ru ? "НАБОРЫ С ОГРАНИЧЕНИЯМИ" : "DEGRADED DATASETS"}</div>
          <div className="mt-3 text-2xl font-semibold">{connected ? `${failedDatasets.length} / ${health.datasets.length}` : "—"}</div><div className="mt-1 text-xs text-white/45">{ru ? "Не скрываем провалы и задержки" : "Missing or delayed feeds are not hidden"}</div></div>
        <div className="rounded-xl border border-white/[.10] bg-white/[.035] p-4"><div className="flex items-center gap-2 text-[10px] tracking-[.1em] text-white/55"><BookOpen size={14}/> {ru ? "ОПУБЛИКОВАННЫЕ СВОДКИ" : "EDITORIAL BRIEFINGS"}</div>
          <div className="mt-3 text-2xl font-semibold">{wire.isSuccess ? wire.data.entries.length : "—"}</div><div className="mt-1 text-xs text-white/45">{ru ? "Версионные заметки, не торговые сигналы" : "Versioned observations, not trade signals"}</div></div>
      </div>
    </div>
    <div className="grid gap-3 p-4 sm:p-5 lg:grid-cols-3">
      {visible.map((entry) => {
        const hoursOld = (Date.now() - Date.parse(entry.asOf)) / 3_600_000;
        const dated = hoursOld > 24;
        return <article key={entry.id} className="flex min-h-[230px] flex-col rounded-xl border border-white/[.09] bg-black/25 p-5">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold tracking-[.08em] text-[#ff9d87]"><span>{entry.topic}</span><span className="text-white/30">/</span><span className="text-white/60">{entry.status === "OBSERVED_SNAPSHOT" ? (ru ? "Срез источника" : "Source snapshot") : (ru ? "Анализ источников" : "Source-based analysis")}</span></div>
          <h3 className="mt-4 text-lg font-semibold leading-6 tracking-[-.025em]">{ru ? entry.titleRu : entry.titleEn}</h3>
          <p className="mt-3 flex-1 text-xs leading-[1.65] text-white/55">{ru ? entry.bodyRu : entry.bodyEn}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4 text-[10px] text-white/50"><Clock3 size={12}/><span>{ru ? "Срез: " : "As of: "}{sourceTime(entry.asOf, ru)}</span>{dated ? <span className="rounded border border-amber-400/30 px-1.5 py-0.5 text-amber-200">{ru ? "Исторический" : "Historical"}</span> : null}</div>
          <a className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#ff9e8b] hover:underline" href={entry.sourcePath}>{ru ? "Проверить источник" : "Inspect source"} <ArrowRight size={13}/></a>
        </article>;
      })}
      {!wire.isPending && visible.length === 0 ? <div className="col-span-full rounded-xl border border-dashed border-white/15 p-6 text-sm text-white/65">{ru ? "Публикаций пока нет. История не подменяется выдуманными отчётами." : "No verified briefings are published yet. No synthetic replacements."}</div> : null}
      {wire.isPending ? <div className="col-span-full p-6 text-sm text-white/55">{ru ? "Загружаем канал..." : "Loading the wire..."}</div> : null}
    </div>
    {connected && failedDatasets.length > 0 && !compact ? <div className="mx-4 mb-5 rounded-xl border border-[#ff9879]/25 bg-[#ff9879]/[.055] p-4 sm:mx-5"><div className="mb-2 text-[11px] font-bold text-[#ffab95]">{ru ? "ИСТОЧНИКИ, ТРЕБУЮЩИЕ ВНИМАНИЯ" : "DATASETS NEEDING ATTENTION"}</div><div className="flex flex-wrap gap-2">{failedDatasets.slice(0, 14).map(({dataset,status}) => <span key={dataset} className="rounded-lg border border-white/10 px-2.5 py-2 text-[11px] text-white/65">{dataset}: <b className="text-white">{status}</b></span>)}</div></div> : null}
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[.09] px-5 py-4 text-[11px] text-white/45 sm:px-7">
      <span>{ru ? "Редакционный канал отделён от Decision Engine и не влияет на торговлю." : "Editorial reports are isolated from the trading decision engine."}</span>
      {!compact ? <Link to="/data" className="font-bold text-[#ff9e8b]">{ru ? "Полный Data Observatory →" : "Open Data Observatory →"}</Link> : null}
    </div>
  </section>;
}
