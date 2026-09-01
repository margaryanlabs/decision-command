import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, Clock3, Eye, Radio, ShieldCheck, Sparkles } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import type { LiveProofEvent, LiveWatchEvent } from "@/data/intelligence/use-live-proof";
import { useI18n } from "@/lib/i18n";
import { fetchPublicReadModelRows, publicReadModelConfigured } from "@/lib/public-read-model";

export const Route = createFileRoute("/live/$proofSlug")({
  head: () => ({
    meta: [
      { title: "VETO LIVE — Decision proof" },
      { name: "description", content: "A timestamped public proof of a canonical VETO market decision." },
      { property: "og:title", content: "VETO LIVE — Decision proof" },
      { property: "og:description", content: "Don’t trust the pitch. Inspect the timestamped decision." },
    ],
  }),
  component: DecisionProofPage,
});

const labels: Record<string, string> = {
  ENTER_LONG: "ENTER LONG",
  ENTER_SHORT: "ENTER SHORT",
  WAIT: "WAIT",
  VETO: "VETO",
};

const reasonText: Record<string, { en: string; ru: string }> = {
  ADMISSION_CONFIRMED: { en: "Directional evidence cleared the canonical VETO admission gate.", ru: "Направленное evidence прошло канонический admission gate VETO." },
  WAIT_FOR_CONFIRMATION: { en: "Evidence was not strong enough to justify changing the decision.", ru: "Evidence было недостаточно сильным, чтобы оправдать изменение решения." },
  MARKET_SAFETY_BLOCK: { en: "Market Safety blocked directional admission at this timestamp.", ru: "Market Safety блокировал направленный вход в этот момент." },
  CANONICAL_DIRECTION_CONFLICT: { en: "Long and short canonical evidence conflicted, so VETO failed closed to WAIT.", ru: "Канонические long и short evidence конфликтовали, поэтому VETO fail-closed оставался в WAIT." },
  EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE: { en: "Expected edge did not clear execution cost and the risk hurdle.", ru: "Ожидаемый edge не перекрывал стоимость исполнения и risk hurdle." },
  INCOMPLETE_INDEPENDENT_EVIDENCE: { en: "Independent evidence coverage was incomplete.", ru: "Покрытие независимых evidence было неполным." },
};

function DecisionProofPage() {
  const { proofSlug } = Route.useParams();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [proof, setProof] = useState<LiveProofEvent | null>(null);
  const [watch, setWatch] = useState<LiveWatchEvent[]>([]);
  const [status, setStatus] = useState<"LOADING" | "READY" | "NOT_FOUND" | "UNAVAILABLE">("LOADING");

  useEffect(() => {
    if (!publicReadModelConfigured) {
      setStatus("UNAVAILABLE");
      return;
    }
    const controller = new AbortController();
    Promise.all([
      fetchPublicReadModelRows<LiveProofEvent>(
        `/veto_live_decision_history?proof_slug=eq.${encodeURIComponent(proofSlug)}&select=*&limit=1`,
        controller.signal,
      ),
      fetchPublicReadModelRows<LiveWatchEvent>(
        `/veto_live_watch_events?proof_slug=eq.${encodeURIComponent(proofSlug)}&select=*&order=observed_at.desc&limit=12`,
        controller.signal,
      ),
    ]).then(([proofs, events]) => {
      const row = proofs[0] ?? null;
      setProof(row);
      setWatch(events);
      setStatus(row ? "READY" : "NOT_FOUND");
    }).catch(() => setStatus("UNAVAILABLE"));
    return () => controller.abort();
  }, [proofSlug]);

  return (
    <main className="min-h-screen bg-[#040506] text-white">
      <PublicNav />
      <section className="mx-auto max-w-[1180px] px-5 py-12 sm:px-8 lg:py-20">
        <a href="/live" className="inline-flex items-center gap-2 text-xs font-semibold text-white/45 hover:text-white"><ArrowLeft className="size-4" />{ru ? "Назад в BTC LIVE" : "Back to BTC LIVE"}</a>

        {status !== "READY" || !proof ? (
          <div className="mt-12 rounded-[1.8rem] border border-white/[.08] bg-white/[.018] p-8 text-center sm:p-12">
            <Radio className="mx-auto size-6 text-white/22" />
            <h1 className="mt-5 text-3xl font-semibold tracking-[-.04em]">{status === "NOT_FOUND" ? (ru ? "Proof не найден" : "Proof not found") : status === "UNAVAILABLE" ? (ru ? "Proof ledger недоступен" : "Proof ledger unavailable") : (ru ? "Загружаем proof" : "Loading proof")}</h1>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-white/38">{ru ? "VETO не подставляет демонстрационные решения. Эта страница показывает только запись, существующую в immutable LIVE ledger." : "VETO does not substitute demo decisions. This page renders only a record that exists in the immutable LIVE ledger."}</p>
          </div>
        ) : (
          <>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#79e5b5]/18 bg-[#79e5b5]/[.045] px-3 py-1.5 text-[9px] font-bold tracking-[.13em] text-[#8ce8bf]"><CheckCircle2 className="size-3.5" /> TIMESTAMPED PROOF</span>
              <span className="font-mono text-[10px] text-white/28">{proof.proof_slug}</span>
            </div>

            <div className="mt-7 grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
              <article className="rounded-[2rem] border border-white/[.085] bg-[linear-gradient(145deg,rgba(16,19,22,.94),rgba(6,8,10,.99))] p-7 sm:p-10">
                <div className="text-[10px] font-semibold tracking-[.15em] text-white/32">{proof.event_kind.replaceAll("_", " ")}</div>
                <div className="mt-7 flex flex-wrap items-end gap-4">
                  {proof.previous_decision && proof.event_kind === "DECISION_CHANGED" ? <><span className="text-3xl font-semibold tracking-[-.04em] text-white/30 sm:text-5xl">{labels[proof.previous_decision]}</span><span className="pb-1 text-2xl text-primary">→</span></> : null}
                  <h1 className="text-[clamp(3.8rem,9vw,7.5rem)] font-semibold leading-none tracking-[-.075em]">{labels[proof.decision]}</h1>
                </div>
                <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 font-mono text-xs text-white/38">
                  <span>{new Date(proof.observed_at).toLocaleString(ru ? "ru-RU" : "en-US")}</span>
                  <span>{proof.previous_confidence == null ? "" : `${Math.round(proof.previous_confidence)} → `}{proof.confidence == null ? "—" : Math.round(proof.confidence)} / 100</span>
                  <span>{proof.market_state ?? "—"}</span>
                </div>
                <p className="mt-8 max-w-3xl text-base leading-8 text-white/62">{reasonText[proof.summary_code]?.[ru ? "ru" : "en"] ?? proof.summary_code.toLowerCase().replaceAll("_", " ")}</p>
                {proof.next_trigger ? <div className="mt-7 rounded-2xl border border-primary/12 bg-primary/[.025] p-5"><div className="text-[9px] font-bold tracking-[.13em] text-primary">{ru ? "ЧТО ДОЛЖНО ИЗМЕНИТЬСЯ ДАЛЬШЕ" : "NEXT RE-EVALUATION TRIGGER"}</div><p className="mt-3 text-sm leading-6 text-white/55">{proof.next_trigger}</p></div> : null}
              </article>

              <div className="grid gap-5">
                <InfoCard icon={ShieldCheck} label="MARKET SAFETY" value={proof.safety_verdict ?? "—"} />
                <InfoCard icon={Eye} label="EVIDENCE COVERAGE" value={proof.evidence_coverage == null ? "—" : `${Math.round(proof.evidence_coverage)}%`} />
                <InfoCard icon={Clock3} label={ru ? "ЗАПИСАНО" : "RECORDED"} value={new Date(proof.observed_at).toLocaleTimeString(ru ? "ru-RU" : "en-US")} />
                <article className="rounded-[1.5rem] border border-white/[.075] bg-white/[.018] p-5">
                  <div className="flex items-center gap-2 text-[9px] font-semibold tracking-[.13em] text-white/30"><Sparkles className="size-4" /> MODEL EVIDENCE</div>
                  <div className="mt-4 space-y-3">
                    {Object.entries(proof.model_context?.providers ?? {}).length ? Object.entries(proof.model_context.providers ?? {}).map(([provider, model]) => (
                      <div key={provider} className="flex items-center justify-between gap-3 border-b border-white/[.05] pb-3 text-xs last:border-0 last:pb-0"><span className="font-semibold text-white/62">{provider}</span><span className="font-mono text-white/35">{model.direction_score == null ? "—" : model.direction_score > .12 ? "BULL" : model.direction_score < -.12 ? "BEAR" : "NEUTRAL"}{model.confidence == null ? "" : ` · ${Math.round(model.confidence)}%`}</span></div>
                    )) : <div className="text-xs leading-5 text-white/30">{ru ? "Multimodel evidence не было приложено к этой записи." : "No multimodel evidence was attached to this record."}</div>}
                  </div>
                </article>
              </div>
            </div>

            <section className="mt-5 rounded-[1.8rem] border border-white/[.075] bg-[#080a0c] p-6 sm:p-8">
              <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.14em] text-white/34"><Radio className="size-4" /> {ru ? "ИЗМЕНЕНИЯ EVIDENCE, ПРИВЯЗАННЫЕ К ЭТОМУ PROOF" : "EVIDENCE CHANGES ATTACHED TO THIS PROOF"}</div>
              {watch.length ? <div className="mt-5 grid gap-3 md:grid-cols-2">{watch.map((event) => <div key={`${event.event_code}-${event.observed_at}`} className="rounded-xl border border-white/[.06] bg-white/[.015] p-4"><div className="text-xs font-semibold text-white/62">{event.event_code.toLowerCase().replaceAll("_", " ")}</div><div className="mt-2 font-mono text-[10px] text-white/30">impact Δ {event.impact_delta > 0 ? "+" : ""}{Math.round(event.impact_delta)}</div></div>)}</div> : <p className="mt-5 text-sm text-white/32">{ru ? "Для этого proof не было factor-change событий выше порога." : "No factor-change events crossed the publishing threshold for this proof."}</p>}
            </section>

            <p className="mx-auto mt-8 max-w-3xl text-center text-[10px] leading-5 text-white/24">{ru ? "Эта страница фиксирует market-level решение VETO в указанный момент. Она не является обещанием доходности, персональной инвестиционной рекомендацией или разрешением на исполнение сделки." : "This page records VETO’s market-level decision at the stated timestamp. It is not a return promise, personalized investment recommendation, or execution authorization."}</p>
          </>
        )}
      </section>
    </main>
  );
}

function InfoCard({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: string }) {
  return <div className="rounded-[1.5rem] border border-white/[.075] bg-white/[.018] p-5"><div className="flex items-center gap-2 text-[9px] font-semibold tracking-[.13em] text-white/28"><Icon className="size-4" />{label}</div><div className="mt-3 font-mono text-lg text-white/65">{value}</div></div>;
}
