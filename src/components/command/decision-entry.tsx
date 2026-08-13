import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Crosshair, ShieldCheck } from "lucide-react";
import { Tag } from "@/components/shared/primitives";
import { saveDecisionIntent } from "@/domain/decision-intent";
import type { TradeSide } from "@/domain/trading";
import { useI18n } from "@/lib/i18n";

const SYMBOLS = ["BTC", "ETH", "SOL", "HYPE"];

export function DecisionEntry() {
  const navigate = useNavigate();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [symbol, setSymbol] = useState("BTC");
  const [side, setSide] = useState<TradeSide>("LONG");
  const [sizeUsd, setSizeUsd] = useState(10_000);

  const openReview = () => {
    const normalizedSize = Math.max(100, Math.round(Number.isFinite(sizeUsd) ? sizeUsd : 0));
    saveDecisionIntent({ symbol, side, sizeUsd: normalizedSize });
    void navigate({ to: "/terminal/$symbol", params: { symbol } });
  };

  return (
    <section className="decision-entry overflow-hidden rounded-[1.6rem] border border-white/[.09] bg-[#090b0d] shadow-[0_28px_90px_rgba(0,0,0,.32)]">
      <div className="grid xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="veto-kicker">VETO / NEW CAPITAL DECISION</span>
            <Tag tone="info">PRE-TRADE</Tag>
          </div>
          <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-[-.05em] sm:text-4xl">
            {ru ? "Какую сделку вы хотите проверить?" : "Which trade should VETO interrogate?"}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-foreground/60">
            {ru
              ? "Сначала фиксируем намерение. Затем рынок, портфель, стоимость исполнения и тезис должны независимо разрешить капитал."
              : "Freeze the intent first. Market, portfolio, execution cost and thesis must then independently admit the capital."}
          </p>
        </div>

        <div className="border-t border-white/[.07] bg-white/[.018] p-5 sm:p-6 xl:min-w-[520px] xl:border-l xl:border-t-0">
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
            <div>
              <div className="label-xs">{ru ? "ИНСТРУМЕНТ" : "INSTRUMENT"}</div>
              <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl border border-white/[.08] bg-black/20 p-1">
                {SYMBOLS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setSymbol(item)}
                    className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${symbol === item ? "bg-white/[.09] text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="label-xs">{ru ? "НАПРАВЛЕНИЕ" : "DIRECTION"}</div>
              <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl border border-white/[.08] bg-black/20 p-1">
                {(["LONG", "SHORT"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setSide(item)}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${side === item ? (item === "LONG" ? "bg-pos/[.1] text-pos" : "bg-neg/[.1] text-neg") : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <label className="mt-3 block">
            <span className="label-xs">
              {ru ? "ПЛАНИРУЕМЫЙ РАЗМЕР, USD" : "PLANNED NOTIONAL, USD"}
            </span>
            <div className="mt-2 flex h-11 items-center rounded-xl border border-white/[.09] bg-black/25 px-3 focus-within:border-primary/35">
              <span className="mr-2 text-sm text-muted-foreground">$</span>
              <input
                type="number"
                min={100}
                step={100}
                value={sizeUsd}
                onChange={(event) => setSizeUsd(Number(event.target.value))}
                className="num min-w-0 flex-1 bg-transparent text-base font-semibold outline-none"
              />
              <Crosshair className="size-4 text-muted-foreground" />
            </div>
          </label>
          <button
            type="button"
            onClick={openReview}
            className="mt-3 flex w-full items-center justify-between rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-[0_16px_40px_rgba(255,85,61,.16)] transition hover:brightness-105"
          >
            <span className="flex items-center gap-2">
              <ShieldCheck className="size-4" />
              {ru ? "Проверить сделку" : "Run pre-trade review"}
            </span>
            <ArrowRight className="size-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
