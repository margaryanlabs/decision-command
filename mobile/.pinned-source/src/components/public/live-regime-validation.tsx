import { Activity, DatabaseZap, Gauge, History, ShieldCheck } from "lucide-react";
import { useLiveRegimeProof } from "@/data/intelligence/use-live-regime-proof";
import { useI18n } from "@/lib/i18n";

const stabilityCopy: Record<string, { en: string; ru: string }> = {
  CONFIRMED: { en: "Confirmed", ru: "Подтверждён" },
  TRANSITION_CANDIDATE: { en: "Transition candidate", ru: "Возможен переход" },
  AMBIGUOUS: { en: "Ambiguous", ru: "Неоднозначный" },
  DATA_GAP: { en: "Data gap", ru: "Разрыв данных" },
};

function number(value: number | null | undefined, digits = 0) {
  return value == null || !Number.isFinite(value) ? "—" : value.toFixed(digits);
}

function pct(value: number | null | undefined) {
  return value == null || !Number.isFinite(value) ? "—" : `${Math.round(value)}%`;
}

export function LiveRegimeValidation() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { regime, proof, transport } = useLiveRegimeProof("BTC");
  const probabilities = regime
    ? Object.entries(regime.probabilities ?? {}).sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, 4)
    : [];
  const proofSampleTrusted = Boolean(proof && proof.sample_size >= 30);

  return (
    <section className="relative border-t border-white/[.06] bg-[#040506]">
      <div className="mx-auto max-w-[1500px] px-5 py-16 sm:px-8 lg:py-20">
        <div className="max-w-4xl">
          <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.15em] text-white/35">
            <History className="size-4" /> VETO / MARKET CONTEXT
          </div>
          <h2 className="mt-5 text-[clamp(2.6rem,5vw,5.2rem)] font-semibold leading-[.95] tracking-[-.06em]">
            {ru ? "Не просто bullish или bearish. Какой рынок сейчас — и насколько эта логика проверена." : "Not just bullish or bearish. What market are we in — and how well is the logic validated?"}
          </h2>
        </div>

        <div className="mt-10 grid gap-5 xl:grid-cols-2">
          <article className="rounded-[1.8rem] border border-white/[.08] bg-[linear-gradient(145deg,rgba(15,18,21,.96),rgba(7,9,11,.99))] p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.14em] text-white/34"><Gauge className="size-4" /> {ru ? "КАНОНИЧЕСКИЙ MARKET REGIME" : "CANONICAL MARKET REGIME"}</div>
              <span className={`rounded-full border px-2.5 py-1 text-[8px] font-bold tracking-[.12em] ${regime ? "border-[#79e5b5]/18 bg-[#79e5b5]/[.045] text-[#8ce8bf]" : "border-white/[.07] text-white/28"}`}>{regime ? "V189 LIVE" : transport}</span>
            </div>

            {regime ? (
              <>
                <div className="mt-7 flex flex-wrap items-end gap-4">
                  <div className="text-4xl font-semibold tracking-[-.05em] sm:text-6xl">{regime.primary_regime.replaceAll("_", " ")}</div>
                  <div className="pb-1 font-mono text-sm text-white/35">{Math.round(regime.regime_confidence)} / 100</div>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Metric label={ru ? "Стабильность" : "Stability"} value={regime.stability_state ? stabilityCopy[regime.stability_state]?.[ru ? "ru" : "en"] ?? regime.stability_state : "—"} />
                  <Metric label={ru ? "Персистентность" : "Persistence"} value={regime.persistence_count == null ? "—" : `${regime.persistence_count}×`} />
                  <Metric label={ru ? "Разрыв top-2" : "Top-2 separation"} value={pct(regime.top_separation)} />
                  <Metric label={ru ? "Качество данных" : "Data quality"} value={pct(regime.data_quality_score)} />
                </div>
                {probabilities.length ? <div className="mt-7 space-y-3">{probabilities.map(([name, raw]) => { const value = Number(raw); return <div key={name}><div className="flex justify-between text-[10px] font-semibold tracking-[.08em] text-white/38"><span>{name.replaceAll("_", " ")}</span><span className="font-mono">{pct(value)}</span></div><div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[.055]"><div className="h-full rounded-full bg-white/55" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div></div>; })}</div> : null}
                <p className="mt-7 text-[10px] leading-5 text-white/27">{ru ? "Этот блок — публичная проекция существующего V189/V190 evidence. Он не создаёт новый regime и не имеет права менять решение VETO." : "This is a public projection of existing V189/V190 evidence. It does not create a new regime or gain authority to change VETO’s decision."}</p>
              </>
            ) : <Empty text={ru ? "Regime появится только после запуска V195 publisher и свежего V189 snapshot." : "Regime appears only after the V195 publisher is running with a fresh V189 snapshot."} />}
          </article>

          <article className="rounded-[1.8rem] border border-white/[.08] bg-white/[.018] p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.14em] text-white/34"><DatabaseZap className="size-4" /> {ru ? "ИСТОРИЧЕСКАЯ ВАЛИДАЦИЯ" : "HISTORICAL VALIDATION"}</div>
              <span className="rounded-full border border-white/[.07] bg-black/20 px-2.5 py-1 text-[8px] font-bold tracking-[.12em] text-white/30">PROOF OF EDGE</span>
            </div>

            {proof ? (
              <>
                <div className="mt-7 flex flex-wrap items-end gap-4">
                  <div className="text-4xl font-semibold tracking-[-.05em] sm:text-5xl">{proof.verdict}</div>
                  <div className="pb-1 font-mono text-sm text-white/35">n = {proof.sample_size}</div>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Metric label={ru ? "Горизонт" : "Horizon"} value={proof.horizon} />
                  <Metric label={ru ? "Expectancy" : "Expectancy"} value={proof.expectancy_bps == null ? "—" : `${number(proof.expectancy_bps, 1)} bps`} />
                  <Metric label="Profit factor" value={number(proof.profit_factor, 2)} />
                  <Metric label={ru ? "Max drawdown" : "Max drawdown"} value={proof.max_drawdown_bps == null ? "—" : `${number(proof.max_drawdown_bps, 0)} bps`} />
                  <Metric label={ru ? "Walk-forward pass" : "Walk-forward pass"} value={proof.pass_rate == null ? "—" : pct(proof.pass_rate <= 1 ? proof.pass_rate * 100 : proof.pass_rate)} />
                  <Metric label={ru ? "Calibration error" : "Calibration error"} value={proof.calibration_error == null ? "—" : number(proof.calibration_error, 3)} />
                </div>
                {proof.weak_regimes?.length ? <div className="mt-6 rounded-2xl border border-[#e7c46d]/12 bg-[#e7c46d]/[.025] p-4"><div className="text-[9px] font-bold tracking-[.12em] text-[#e7c46d]">{ru ? "СЛАБЫЕ РЕЖИМЫ В REPLAY" : "WEAK REGIMES IN REPLAY"}</div><div className="mt-2 flex flex-wrap gap-2">{proof.weak_regimes.map((item) => <span key={item} className="rounded-lg border border-white/[.06] px-2.5 py-1 text-[10px] text-white/43">{item}</span>)}</div></div> : null}
                <div className={`mt-6 rounded-2xl border p-4 ${proofSampleTrusted ? "border-white/[.06] bg-black/15" : "border-[#e7c46d]/15 bg-[#e7c46d]/[.025]"}`}>
                  <div className="flex gap-3"><ShieldCheck className={`mt-0.5 size-4 shrink-0 ${proofSampleTrusted ? "text-white/38" : "text-[#e7c46d]"}`} /><p className="text-[11px] leading-5 text-white/38">{proofSampleTrusted ? (ru ? "Это историческая replay/walk-forward валидация модели, а не вероятность того, что текущая сделка заработает." : "This is historical replay/walk-forward validation of the model, not the probability that the current trade will make money.") : (ru ? "Выборка пока мала. VETO показывает её как недостаточную, а не превращает слабую статистику в рекламное доказательство." : "The sample is still small. VETO marks it as insufficient rather than turning weak statistics into marketing proof.")}</p></div>
                </div>
              </>
            ) : <Empty text={ru ? "Proof-of-Edge появится после настоящего proof_of_edge_v2 backtest run." : "Proof-of-Edge appears after a real proof_of_edge_v2 backtest run."} />}
          </article>
        </div>

        <p className="mx-auto mt-7 max-w-4xl text-center text-[10px] leading-5 text-white/23">{ru ? "Мы намеренно не показываем «47 похожих исторических случаев»: старый replay regime taxonomy и текущий V189 classifier методологически различаются. Similarity появится только после like-for-like validation." : "We intentionally do not show ‘47 similar historical cases’: the older replay regime taxonomy and the current V189 classifier are methodologically different. Similarity will appear only after like-for-like validation."}</p>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-white/[.055] bg-black/15 p-3"><div className="text-[8px] font-semibold uppercase tracking-[.11em] text-white/24">{label}</div><div className="mt-1.5 truncate font-mono text-xs text-white/62">{value}</div></div>;
}

function Empty({ text }: { text: string }) {
  return <div className="mt-7 grid min-h-[250px] place-items-center rounded-2xl border border-dashed border-white/[.07] px-6 text-center"><div><Activity className="mx-auto size-5 text-white/20"/><p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-white/34">{text}</p></div></div>;
}
