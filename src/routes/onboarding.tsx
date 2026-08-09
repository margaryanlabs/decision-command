import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { Wordmark } from "@/components/shared/logo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Set up your trading profile — Moneyset.pro" },
      { name: "description", content: "Define your trading style, risk tolerance and rules before your first session." },
      { property: "og:title", content: "Set up your trading profile — Moneyset.pro" },
      { property: "og:description", content: "Define your trading style, risk tolerance and rules before your first session." },
    ],
  }),
  component: Onboarding,
});

const STEPS = [
  {
    title: "How do you trade?",
    hint: "This shapes your baseline behavioral profile.",
    options: ["Scalper", "Intraday", "Swing", "Position"],
  },
  {
    title: "What is your risk tolerance?",
    hint: "Used to seed your per-trade and daily risk limits.",
    options: ["Conservative · 0.5% per trade", "Balanced · 1% per trade", "Aggressive · 2% per trade"],
  },
  {
    title: "What are you trying to fix?",
    hint: "Moneyset prioritises the signals that matter to you.",
    options: ["Overtrading", "Cutting winners early", "Moving stops", "Position sizing", "Revenge trading"],
  },
  {
    title: "Which venues do you use?",
    hint: "Connect later — the demo runs on simulated data.",
    options: ["Binance", "Bybit", "OKX", "Hyperliquid", "On-chain wallets"],
  },
];

function Onboarding() {
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<Record<number, string>>({});
  const current = STEPS[step]!;
  const last = step === STEPS.length - 1;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-6 py-16">
      <Wordmark />

      <div className="mt-8 flex gap-1.5" aria-hidden="true">
        {STEPS.map((_, i) => (
          <span key={i} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-surface-3")} />
        ))}
      </div>

      <h1 className="mt-8 text-2xl font-semibold tracking-tight">{current.title}</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">{current.hint}</p>

      <div className="mt-6 grid gap-2">
        {current.options.map((o) => {
          const selected = picks[step] === o;
          return (
            <button
              key={o}
              onClick={() => setPicks((p) => ({ ...p, [step]: o }))}
              aria-pressed={selected}
              className={cn(
                "flex items-center justify-between rounded-lg border px-4 py-3.5 text-left text-sm transition-colors",
                selected ? "border-primary/50 bg-primary/10" : "border-hairline bg-surface hover:bg-surface-2",
              )}
            >
              {o}
              {selected ? <Check className="size-4 text-primary" /> : null}
            </button>
          );
        })}
      </div>

      <div className="mt-8 flex items-center justify-between">
        <button
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          className="text-sm text-muted-foreground hover:text-foreground disabled:opacity-40"
        >
          Back
        </button>
        {last ? (
          <Link to="/app" className="rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90">
            Enter Moneyset
          </Link>
        ) : (
          <button
            onClick={() => setStep((s) => s + 1)}
            className="rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Continue
          </button>
        )}
      </div>

      <Link to="/app" className="mt-6 text-center text-xs text-muted-foreground hover:text-foreground">
        Skip and explore the demo
      </Link>
    </main>
  );
}