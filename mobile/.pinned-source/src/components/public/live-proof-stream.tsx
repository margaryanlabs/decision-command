import { Activity, ArrowRight, Clock3, Eye, History, Radio, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { useLiveProof } from "@/data/intelligence/use-live-proof";
import { useVetoLive } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";

const decisionLabel: Record<string, string> = {
  ENTER_LONG: "ENTER LONG",
  ENTER_SHORT: "ENTER SHORT",
  WAIT: "WAIT",
  VETO: "VETO",
};

const eventCopy: Record<string, { en: string; ru: string }> = {
  MARKET_STRUCTURE_SUPPORT_UP: { en: "Market structure strengthened", ru: "Структура рынка усилилась" },
  MARKET_STRUCTURE_SUPPORT_DOWN: { en: "Market structure weakened", ru: "Структура рынка ослабла" },
  DERIVATIVES_SUPPORT_UP: { en: "Derivatives support improved", ru: "Поддержка со стороны деривативов усилилась" },
  DERIVATIVES_SUPPORT_DOWN: { en: "Derivatives pressure increased", ru: "Давление деривативов выросло" },
  MACRO_SUPPORT_UP: { en: "Macro backdrop improved", ru: "Макро-фон улучшился" },
  MACRO_SUPPORT_DOWN: { en: "Macro backdrop weakened", ru: "Макро-фон ухудшился" },
  POSITIONING_SUPPORT_UP: { en: "Positioning support increased", ru: "Поддержка позиционирования усилилась" },
  POSITIONING_SUPPORT_DOWN: { en: "Positioning support weakened", ru: "Поддержка позиционирования ослабла" },
  LIQUIDITY_RISK_RISING: { en: "Liquidity risk increased", ru: "Риск ликвидности вырос" },
  LIQUIDITY_RISK_EASING: { en: "Liquidity risk eased", ru: "Риск ликвидности снизился" },
  EVENT_RISK_RISING: { en: "Event risk increased", ru: "Событийный риск вырос" },
  EVENT_RISK_EASING: { en: "Event risk eased", ru: "Событийный риск снизился" },
};

const thesisCopy: Record<string, { en: string; ru: string }> = {
  ADMISSION_CONFIRMED: {
    en: "Directional evidence cleared VETO’s canonical admission gate.",
    ru: "Направленное evidence прошло канонический admission gate VETO.",
  },
  WAIT_FOR_CONFIRMATION: {
    en: "The evidence has not changed enough to justify a new decision.",
    ru: "Evidence пока не изменилось достаточно, чтобы оправдать новое решение.",
  },
  MARKET_SAFETY_BLOCK: {
    en: "Market Safety is blocking directional admission until risk conditions recover.",
    ru: "Market Safety блокирует направленный вход, пока риск-условия не восстановятся.",
  },
  CANONICAL_DIRECTION_CONFLICT: {
    en: "Canonical long and short admission evidence conflict. VETO fails closed to WAIT.",
    ru: "Канонические long и short evidence конфликтуют. VETO fail-closed остаётся в WAIT.",
  },
  INCOMPLETE_INDEPENDENT_EVIDENCE: {
    en: "Independent evidence coverage is incomplete. VETO is waiting for confirmation.",
    ru: "Покрытие независимых evidence неполное. VETO ждёт подтверждения.",
  },
  EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE: {
    en: "Expected edge does not clear execution cost and the current risk hurdle.",
    ru: "Ожидаемый edge не перекрывает стоимость исполнения и текущий risk hurdle.",
  },
  FORECAST_EDGE_UNOBSERVED: {
    en: "Forecast edge is not sufficiently observed yet.",
    ru: "Forecast edge пока недостаточно подтверждён.",
  },
};

function elapsed(startedAt: string | undefined, ru: boolean) {
  if (!startedAt) return "—";
  const ms = Math.max(0, Date.now() - new Date(startedAt).getTime());
  const minutes = Math.floor(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days) return ru ? `${days}д ${hours % 24}ч` : `${days}d ${hours % 24}h`;
  if (hours) return ru ? `${hours}ч ${minutes % 60}м` : `${hours}h ${minutes % 60}m`;
  return ru ? `${Math.max(1, minutes)}м` : `${Math.max(1, minutes)}m`;
}

function clock(ts: string, locale: string) {
  return new Date(ts).toLocaleTimeString(locale === "ru" ? "ru-RU" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function LiveProofStream() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { snapshot } = useVetoLive("BTC");
  const proof = useLiveProof("BTC");
  const monitoring = proof.monitoring as (typeof proof.monitoring & {
    last_summary_code?: string | null;
    last_reason_codes?: string[];
    last_next_trigger?: string | null;
  }) | null;
  const summaryCode = monitoring?.last_summary_code ?? proof.latest?.summary_code ?? snapshot.summaryCode;
  const thesis = thesisCopy[summaryCode]?.[ru ? "ru" : "en"]
    ?? (ru ? summaryCode.toLowerCase().replaceAll("_", " ") : summaryCode.toLowerCase().replaceAll("_", " "));
  const nextTrigger = monitoring?.last_next_trigger ?? proof.latest?.next_trigger ?? snapshot.nextTrigger;
  const changed = proof.latestDecisionChange;

  return (
    <section className="relative border-t border-white/[.06] bg-[#050607] pb-28">
      <div className="mx-auto max-w-[1500px] px-5 py-16 sm:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-4xl">
            <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.15em] text-primary">
              <Radio className="size-4" /> VETO CONTINUOUS DECISION ENGINE
            </div>
            <h2 className="mt-5 text-[clamp(2.7rem,5.4vw,5.8rem)] font-semibold leading-[.94] tracking-[-.06em]">
              {ru ? "Рынок меняется. Решение меняется только тогда, когда есть причина." : "The market changes. The decision changes only when the evidence earns it."}
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <StatusPill icon={Clock3} label={ru ? "Наблюдаем" : "Watching"} value={elapsed(proof.monitoring?.monitoring_started_at, ru)} />
            <StatusPill icon={Activity} label={ru ? "Оценок" : "Evaluations"} value={proof.monitoring ? String(proof.monitoring.evaluations_seen) : "—"} />
            <StatusPill icon={History} label={ru ? "Proof events" : "Proof events"} value={proof.monitoring ? String(proof.monitoring.proof_events_seen) : "—"} />
          </div>
        </div>

        <div className="mt-10 grid gap-5 xl:grid-cols-[1.05fr_.95fr]">
          <article className="rounded-[1.8rem] border border-white/[.08] bg-[linear-gradient(145deg,rgba(15,18,21,.96),rgba(7,9,11,.99))] p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.14em] text-white/36"><Eye className="size-4" /> {ru ? "ТЕКУЩИЙ ТЕЗИС" : "CURRENT THESIS"}</div>
              <div className="rounded-full border border-white/[.07] bg-black/20 px-3 py-1 text-[9px] font-semibold tracking-[.12em] text-white/34">CANONICAL VETO</div>
            </div>
            <div className="mt-7 flex flex-wrap items-end gap-4">
              <div className="text-4xl font-semibold tracking-[-.05em] sm:text-6xl">{decisionLabel[snapshot.state] ?? "—"}</div>
              <div className="pb-1 font-mono text-sm text-white/38">{snapshot.confidence == null ? "—" : `${Math.round(snapshot.confidence)} / 100`}</div>
            </div>
            <p className="mt-6 max-w-3xl text-base leading-8 text-white/65 sm:text-lg">{thesis}</p>
            <div className="mt-7 rounded-2xl border border-primary/12 bg-primary/[.025] p-5">
              <div className="flex items-center gap-2 text-[9px] font-semibold tracking-[.14em] text-primary"><Zap className="size-3.5" /> {ru ? "СЛЕДУЮЩИЙ ТРИГГЕР" : "NEXT RE-EVALUATION TRIGGER"}</div>
              <p className="mt-3 text-sm leading-6 text-white/58">{nextTrigger ?? (ru ? "VETO ждёт следующего подтверждённого изменения evidence." : "VETO is waiting for the next trusted evidence change.")}</p>
            </div>
          </article>

          <article className="rounded-[1.8rem] border border-white/[.08] bg-white/[.018] p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.14em] text-white/36"><Activity className="size-4" /> LIVE WATCH</div>
              <div className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[8px] font-bold tracking-[.12em] ${proof.isLive ? "border-[#79e5b5]/18 bg-[#79e5b5]/[.045] text-[#8ce8bf]" : "border-white/[.07] text-white/28"}`}><span className={`size-1.5 rounded-full ${proof.isLive ? "animate-pulse bg-[#79e5b5]" : "bg-white/25"}`} />{proof.isLive ? "LIVE" : "AWAITING LEDGER"}</div>
            </div>
            {proof.watch.length ? (
              <div className="mt-5 divide-y divide-white/[.055]">
                {proof.watch.slice(0, 6).map((event) => {
                  const copy = eventCopy[event.event_code];
                  return (
                    <div key={`${event.event_code}-${event.observed_at}-${event.impact_delta}`} className="grid grid-cols-[64px_1fr_auto] items-center gap-3 py-4">
                      <div className="font-mono text-[10px] text-white/28">{clock(event.observed_at, locale)}</div>
                      <div className="text-sm text-white/62">{copy ? copy[ru ? "ru" : "en"] : event.event_code.toLowerCase().replaceAll("_", " ")}</div>
                      <div className={`font-mono text-xs ${event.impact_delta > 0 ? "text-[#8ce8bf]" : "text-[#ff9b88]"}`}>{event.impact_delta > 0 ? "+" : ""}{Math.round(event.impact_delta)}</div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-6 grid min-h-[230px] place-items-center rounded-2xl border border-dashed border-white/[.07] text-center">
                <div className="max-w-sm px-5"><Radio className="mx-auto size-5 text-white/20"/><p className="mt-3 text-sm leading-6 text-white/35">{ru ? "LIVE WATCH заполнится только реальными изменениями factor evidence после запуска V194 publisher." : "LIVE WATCH fills only with real factor-evidence changes after the V194 publisher is running."}</p></div>
              </div>
            )}
          </article>
        </div>

        <div className="mt-5 grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
          <article className="rounded-[1.7rem] border border-primary/15 bg-[radial-gradient(circle_at_80%_10%,rgba(255,85,61,.10),transparent_22rem),#090a0c] p-6 sm:p-8">
            <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.14em] text-primary"><Sparkles className="size-4" /> {ru ? "ПОСЛЕДНЕЕ ИЗМЕНЕНИЕ РЕШЕНИЯ" : "LATEST DECISION CHANGE"}</div>
            {changed ? (
              <>
                <div className="mt-6 flex flex-wrap items-center gap-3 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">
                  <span className="text-white/35">{decisionLabel[changed.previous_decision ?? ""] ?? "—"}</span>
                  <ArrowRight className="size-6 text-primary" />
                  <span>{decisionLabel[changed.decision]}</span>
                </div>
                <div className="mt-4 flex flex-wrap gap-3 text-xs text-white/35">
                  <span>{clock(changed.observed_at, locale)}</span>
                  <span>•</span>
                  <span>{changed.previous_confidence == null ? "—" : Math.round(changed.previous_confidence)} → {changed.confidence == null ? "—" : Math.round(changed.confidence)}</span>
                  <span>•</span>
                  <span>{changed.model_context?.providers?.["KRONOS"] ? "Kronos evidence attached" : (ru ? "Kronos пока не приложен" : "Kronos not attached yet")}</span>
                </div>
                <a href={`/live/${changed.proof_slug}`} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 text-xs font-semibold text-primary-foreground">{ru ? "Открыть доказательство" : "Open proof"} <ArrowRight className="size-4" /></a>
              </>
            ) : (
              <p className="mt-6 text-sm leading-7 text-white/38">{ru ? "Первое DECISION CHANGED появится только после реального перехода канонического решения." : "The first DECISION CHANGED proof appears only after a real canonical decision transition."}</p>
            )}
          </article>

          <article className="rounded-[1.7rem] border border-white/[.075] bg-[#080a0c] p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.14em] text-white/36"><ShieldCheck className="size-4" /> {ru ? "ПУБЛИЧНАЯ ИСТОРИЯ ДОКАЗАТЕЛЬСТВ" : "PUBLIC PROOF HISTORY"}</div>
              <span className="text-[8px] font-semibold tracking-[.12em] text-white/25">APPEND ONLY</span>
            </div>
            {proof.proofs.length ? (
              <div className="mt-5 divide-y divide-white/[.055]">
                {proof.proofs.slice(0, 5).map((event) => (
                  <a key={event.proof_slug} href={`/live/${event.proof_slug}`} className="grid grid-cols-[74px_1fr_auto] items-center gap-3 py-4 transition hover:bg-white/[.018]">
                    <div className="font-mono text-[10px] text-white/27">{clock(event.observed_at, locale)}</div>
                    <div><div className="text-sm font-semibold text-white/72">{event.event_kind.replaceAll("_", " ")}</div><div className="mt-1 text-[11px] text-white/32">{decisionLabel[event.decision]} · {event.confidence == null ? "—" : Math.round(event.confidence)}/100</div></div>
                    <ArrowRight className="size-4 text-white/25" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="mt-6 text-sm leading-7 text-white/35">{ru ? "История появится после первой канонической оценки, записанной V194 publisher." : "History appears after the first canonical evaluation recorded by the V194 publisher."}</p>
            )}
          </article>
        </div>
      </div>
    </section>
  );
}

function StatusPill({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: string }) {
  return <div className="min-w-[118px] rounded-xl border border-white/[.07] bg-white/[.018] px-4 py-3"><div className="flex items-center gap-2 text-[8px] font-semibold uppercase tracking-[.12em] text-white/25"><Icon className="size-3" />{label}</div><div className="mt-1.5 font-mono text-sm text-white/62">{value}</div></div>;
}
