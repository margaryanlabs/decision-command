import { Link } from "@tanstack/react-router";
import { Activity, ArrowUpRight, Clock3, DatabaseZap, ShieldAlert } from "lucide-react";
import { useDecisionRadar, type VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";

const FOCUS = ["BTC", "ETH", "SOL"];

function assessment(state: VetoLiveSnapshot, ru: boolean): { label: string; action: string; style: string } {
  if (!state.isLive || state.evidencePhase !== "LIVE")
    return { label: ru ? "НЕТ ПОДТВЕРЖДЕНИЯ" : "UNVERIFIED", action: ru ? "Сначала восстановить свежесть источников. Позицию по этому экрану не оценивать." : "Restore data freshness before drawing a directional conclusion.", style: "border-white/15 text-white/55" };
  if (state.state === "VETO")
    return { label: "VETO", action: ru ? "Исследовать причину блокировки. Новый анализ — только после изменения условий." : "Inspect the hard block. Reassess only once conditions change.", style: "border-[#fe7669]/35 text-[#ff9d91]" };
  if (state.state === "WAIT")
    return { label: "WAIT", action: ru ? "Ожидать новых подтверждений, не считать ожидание торговой рекомендацией." : "Wait for further evidence; a WAIT state is not a trading instruction.", style: "border-amber-300/25 text-amber-200" };
  if (state.state === "ENTER_LONG" || state.state === "ENTER_SHORT")
    return { label: "ADMISSION / " + (state.state === "ENTER_LONG" ? "LONG" : "SHORT"), action: ru ? "Обнаружен свежий расчёт допуска VETO. Перед любым действием отдельно проверь риск, капитал, исполнение и срок актуальности." : "A fresh VETO admission is present. Independently inspect risk, capital, execution and expiry before any action.", style: "border-emerald-300/25 text-emerald-200" };
  return { label: "OBSERVE", action: ru ? "Исследовать состояние рынка без направления сделки." : "Observe the market without inferring a trade direction.", style: "border-white/15 text-white/55" };
}

function utcTime(value: number | null, ru: boolean) {
  if (value === null || !Number.isFinite(value) || value <= 0) return "—";
  return new Date(value).toLocaleString(ru ? "ru-RU" : "en-US", {
    timeZone: "UTC", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }) + " UTC";
}

export function VetoChiefIntelligence() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  // Source-of-truth only: these existing hooks are also used in the LIVE terminal.
  // Never synthesize a decision from price candles or editorial text.
  const { bySymbol, admission, safety, markets } = useDecisionRadar(FOCUS);

  return <section className="mb-12 overflow-hidden rounded-[1.5rem] border border-white/[.10] bg-[#0b0e12] text-white" aria-label="VETO Decision Intelligence">
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 p-5 sm:p-7">
      <div>
        <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.15em] text-[#ff9b83]"><Activity size={14}/> VETO / DECISION INTELLIGENCE</div>
        <h2 className="mt-3 text-2xl font-semibold tracking-[-.045em] sm:text-3xl">{ru ? "Три рынка. Реальные проверки. Никаких догадок." : "Three markets. Actual checks. No guesswork."}</h2>
        <p className="mt-3 max-w-3xl text-xs leading-6 text-white/55">{ru ? "Непосредственная проекция действующего движка Trade Admission и Market Safety, а не мнение редакционного ИИ. При задержках или неполном источнике вывод блокируется." : "Live projections from the existing Trade Admission and Market Safety engines, not an editorial AI opinion. Stale or incomplete source evidence fails closed."}</p>
      </div>
      <Link to="/live" className="inline-flex items-center gap-2 rounded-xl border border-[#ff987f]/35 px-4 py-3 text-xs font-bold text-[#ff9c85] hover:bg-white/5">{ru ? "Открыть VETO NOW" : "Open VETO NOW"}<ArrowUpRight size={15}/></Link>
    </div>
    <div className="grid gap-3 p-4 lg:grid-cols-3 sm:p-5">
      {FOCUS.map((symbol) => {
        const data = bySymbol[symbol];
        if (!data) return <article key={symbol} className="rounded-xl border border-white/10 bg-black/25 p-5"><h3 className="text-lg font-bold">{symbol}</h3><p className="mt-4 text-xs text-white/45">{ru ? "Ожидание источника." : "Waiting for evidence."}</p></article>;
        const posture = assessment(data, ru);
        const observedAt = data.isLive ? data.updatedAt : null;
        const reasons = data.reasonCodes.slice(0, 3);
        return <article key={symbol} className="flex min-h-[310px] flex-col rounded-xl border border-white/[.09] bg-black/25 p-5">
          <div className="flex items-center justify-between gap-2"><h3 className="text-xl font-semibold">{symbol}</h3><span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${posture.style}`}>{posture.label}</span></div>
          <p className="mt-5 min-h-[50px] text-sm leading-6 text-white/75">{posture.action}</p>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-white/[.035] p-3"><span className="text-white/40">{ru ? "Качество данных" : "Data integrity"}</span><div className="mt-1 font-semibold">{data.isLive && data.dataIntegrity !== null ? Math.round(data.dataIntegrity) + " / 100" : "—"}</div></div>
            <div className="rounded-lg bg-white/[.035] p-3"><span className="text-white/40">{ru ? "Уверенность модели" : "Model confidence"}</span><div className="mt-1 font-semibold">{data.isLive && data.confidence !== null ? Math.round(data.confidence) + "%" : "—"}</div></div>
          </div>
          <div className="mt-4 text-[11px] leading-5 text-white/45"><span className="inline-flex items-center gap-1"><Clock3 size={12}/>{ru ? "Подтверждено: " : "Verified at: "}{utcTime(observedAt, ru)}</span></div>
          {reasons.length > 0 ? <div className="mt-3 line-clamp-3 break-words text-[10px] leading-5 text-white/55">{reasons.join(" · ")}</div> : null}
          {data.isLive && data.nextTrigger ? <p className="mt-3 text-[10px] leading-5 text-white/55"><b className="text-white/75">{ru ? "Пересмотреть при: " : "Recheck when: "}</b>{data.nextTrigger}</p> : null}
          <div className="mt-auto pt-5 text-[10px] font-semibold tracking-wide text-white/35">{data.isLive ? "EVIDENCE: " + data.decision.source : "EVIDENCE UNAVAILABLE"} · {data.evidencePhase}</div>
        </article>;
      })}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-4 text-[10px] text-white/50 sm:px-7">
      <span className="inline-flex items-center gap-1.5"><DatabaseZap size={13}/>{ru ? "Транспорт: " : "Transport: "} {markets.connection} · {ru ? "Допуск: " : "Admission: "}{admission.status} · {ru ? "Безопасность: " : "Safety: "}{safety.status}</span>
      <span className="inline-flex items-center gap-1.5"><ShieldAlert size={13}/>{ru ? "Результаты исследований не являются исполненными ордерами." : "Research assessments are not executed orders."}</span>
    </div>
  </section>;
}
