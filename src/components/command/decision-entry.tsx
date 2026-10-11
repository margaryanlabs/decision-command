import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Crosshair, ShieldCheck, Activity, Layers3, Zap } from "lucide-react";
import { Tag } from "@/components/shared/primitives";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { saveDecisionIntent } from "@/domain/decision-intent";
import type { TradeSide } from "@/domain/trading";
import { useI18n } from "@/lib/i18n";
import { useActiveAsset } from "@/lib/active-asset-context";

export function DecisionEntry() {
  const navigate = useNavigate();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { symbol, setSymbol } = useActiveAsset();
  const [side, setSide] = useState<TradeSide>("LONG");
  const [sizeUsd, setSizeUsd] = useState(10_000);

  const openReview = () => {
    const normalizedSize = Math.max(100, Math.round(Number.isFinite(sizeUsd) ? sizeUsd : 0));
    saveDecisionIntent({ symbol, side, sizeUsd: normalizedSize });
    void navigate({ to: "/terminal/$symbol", params: { symbol } });
  };

  return (
    <section className="veto-command-hero">
      <div className="relative z-10 grid min-h-[330px] xl:grid-cols-[minmax(0,1.15fr)_minmax(470px,.85fr)] xl:items-stretch">
        <div className="flex flex-col justify-between p-5 sm:p-7 lg:p-8 xl:p-9">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="veto-eyebrow">VETO / CAPITAL ADMISSION</span>
              <Tag tone="info">PRE-TRADE</Tag>
            </div>
            <h1 className="veto-section-title mt-5 max-w-4xl text-[2.45rem] font-semibold sm:text-5xl lg:text-[3.45rem]">
              {ru ? "Не ищите вход. Сначала докажите, что капитал вообще должен участвовать." : "Do not hunt the entry. Prove the capital deserves to participate."}
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-foreground/58 sm:text-[15px] sm:leading-7">
              {ru
                ? "VETO разбирает сделку до исполнения: рынок, ликвидность, режим, риск портфеля, стоимость исполнения и качество тезиса должны независимо пройти проверку."
                : "VETO interrogates the trade before execution. Market structure, liquidity, regime, portfolio risk, execution cost and thesis quality must independently survive the gate."}
            </p>
          </div>

          <div className="mt-7 grid gap-2 sm:grid-cols-3 xl:max-w-2xl">
            <SignalChip icon={<Activity className="size-3.5" />} label={ru ? "ЖИВОЙ РЫНОК" : "LIVE MARKET"} value={ru ? "Наблюдаем" : "Observed"} />
            <SignalChip icon={<Layers3 className="size-3.5" />} label={ru ? "РЕЖИМ" : "REGIME"} value={ru ? "Вероятностный" : "Probabilistic"} />
            <SignalChip icon={<Zap className="size-3.5" />} label={ru ? "РЕШЕНИЕ" : "DECISION"} value="ENTER / WAIT / VETO" />
          </div>
        </div>

        <div className="relative border-t border-white/[.07] bg-black/[.12] p-5 sm:p-6 xl:border-l xl:border-t-0 xl:p-7">
          <div className="absolute inset-x-7 top-0 h-px bg-gradient-to-r from-primary/60 via-primary/10 to-transparent xl:inset-y-7 xl:left-0 xl:right-auto xl:h-auto xl:w-px" />
          <div className="flex h-full flex-col justify-center">
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[.2em] text-muted-foreground">{ru ? "НОВОЕ НАМЕРЕНИЕ" : "NEW INTENT"}</div>
                <div className="mt-1 text-lg font-semibold tracking-[-.025em]">{ru ? "Зафиксируйте сделку" : "Freeze the trade first"}</div>
              </div>
              <span className="num rounded-full border border-white/[.075] bg-white/[.02] px-3 py-1.5 text-[9px] text-muted-foreground">ID / DRAFT</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="label-xs">{ru ? "ИНСТРУМЕНТ" : "INSTRUMENT"}</div>
                <div className="veto-command-input mt-2 grid grid-cols-2 gap-1 rounded-xl p-1 sm:grid-cols-5">
                  {PRODUCTION_DECISION_SYMBOLS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setSymbol(item)}
                      className={`rounded-lg px-2 py-2.5 text-xs font-semibold transition ${symbol === item ? "bg-white/[.095] text-foreground shadow-[inset_0_1px_rgba(255,255,255,.04)]" : "text-muted-foreground hover:bg-white/[.03] hover:text-foreground"}`}
                    >
                      <AssetIdentity symbol={item} size={22} compact />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="label-xs">{ru ? "НАПРАВЛЕНИЕ" : "DIRECTION"}</div>
                <div className="veto-command-input mt-2 grid grid-cols-2 gap-1 rounded-xl p-1">
                  {(["LONG", "SHORT"] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setSide(item)}
                      className={`rounded-lg px-3 py-2.5 text-xs font-semibold transition ${side === item ? (item === "LONG" ? "bg-pos/[.11] text-pos shadow-[inset_0_0_0_1px_rgba(101,229,162,.08)]" : "bg-neg/[.11] text-neg shadow-[inset_0_0_0_1px_rgba(255,100,93,.08)]") : "text-muted-foreground hover:bg-white/[.03] hover:text-foreground"}`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="mt-4 block">
              <span className="label-xs">{ru ? "ПЛАНИРУЕМЫЙ РАЗМЕР, USD" : "PLANNED NOTIONAL, USD"}</span>
              <div className="veto-command-input mt-2 flex h-12 items-center rounded-xl px-3.5">
                <span className="mr-2 text-sm text-muted-foreground">$</span>
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={sizeUsd}
                  onChange={(event) => setSizeUsd(Number(event.target.value))}
                  className="num min-w-0 flex-1 bg-transparent text-lg font-semibold outline-none"
                />
                <Crosshair className="size-4 text-muted-foreground" />
              </div>
            </label>

            <button
              type="button"
              onClick={openReview}
              className="veto-primary-button mt-4 flex w-full items-center justify-between rounded-xl px-4 py-3.5 text-sm font-semibold text-primary-foreground transition hover:brightness-105 active:translate-y-px"
            >
              <span className="flex items-center gap-2.5">
                <span className="grid size-7 place-items-center rounded-lg bg-black/10"><ShieldCheck className="size-4" /></span>
                {ru ? "Запустить проверку сделки" : "Run capital admission"}
              </span>
              <ArrowRight className="size-4" />
            </button>

            <div className="mt-3 flex items-center justify-between gap-3 text-[10px] text-muted-foreground">
              <span>{ru ? "Без исполнения ордера" : "No order execution"}</span>
              <span className="num">MARKET → RISK → DECISION</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function SignalChip({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="veto-stat-chip rounded-xl px-3.5 py-3">
      <div className="flex items-center gap-2 text-primary">{icon}<span className="text-[8px] font-bold tracking-[.16em] text-muted-foreground">{label}</span></div>
      <div className="mt-1.5 truncate text-[11px] font-medium text-foreground/82">{value}</div>
    </div>
  );
}