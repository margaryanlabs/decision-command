import { ArrowRight, Brain, ChevronDown, Eye, ShieldAlert } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { AssetMark } from "@/components/shared/asset-identity";
import { EvidenceBadge } from "@/components/shared/evidence-badge";
import { useVetoLive } from "@/data/intelligence/use-veto-live";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { isCurrentDecision } from "@/domain/current-decision";
import { useActiveAsset } from "@/lib/active-asset-context";
import { useI18n } from "@/lib/i18n";

function stateTone(state: string) {
  if (state.startsWith("ENTER")) return "text-pos";
  if (state === "VETO") return "text-neg";
  if (state === "WAIT") return "text-warn";
  return "text-info";
}

function compactState(state: string, ru: boolean) {
  if (state === "ENTER_LONG") return "ENTER LONG";
  if (state === "ENTER_SHORT") return "ENTER SHORT";
  if (state === "WAIT") return "WAIT";
  if (state === "VETO") return "VETO";
  return ru ? "НЕТ РЕШЕНИЯ" : "NO CURRENT DECISION";
}

function primaryAction(state: string, symbol: string, ru: boolean) {
  if (state === "ENTER_LONG" || state === "ENTER_SHORT") {
    return {
      kind: "terminal" as const,
      label: ru ? "Проверить сделку" : "Review trade",
      icon: ArrowRight,
    };
  }
  if (state === "VETO") {
    return {
      kind: "risk" as const,
      label: ru ? "Показать блокеры" : "Show blockers",
      icon: ShieldAlert,
    };
  }
  if (state === "WAIT") {
    return {
      kind: "ai" as const,
      label: ru ? "Что должно измениться?" : "What must change?",
      icon: Brain,
      q: ru
        ? `Что должно измениться, чтобы ${symbol} перешёл из WAIT в ENTER? Используй только текущий VETO evidence.`
        : `What must change for ${symbol} to move from WAIT to ENTER? Use current VETO evidence only.`,
    };
  }
  return {
    kind: "eye" as const,
    label: ru ? "Открыть evidence" : "Inspect evidence",
    icon: Eye,
  };
}

export function GlobalDecisionStrip() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { symbol, symbols, setSymbol } = useActiveAsset();
  const { snapshot } = useVetoLive(symbol);
  const now = useEvidenceClock();
  // Reuse the exact point-in-time fail-closed check from DecisionWorkspace.
  // A recent timestamp alone is not proof that the decision is LIVE.
  const decisionCurrent = isCurrentDecision(snapshot, now);
  const displayedState = decisionCurrent ? snapshot.state : "UNAVAILABLE";
  const quoteVisible = snapshot.price !== null && Number.isFinite(snapshot.price)
    && (snapshot.priceState === "LIVE" || snapshot.priceState === "STALE");
  const quoteCurrent = quoteVisible && snapshot.priceState === "LIVE" && !snapshot.hydrating
    && snapshot.priceUpdatedAt !== null && snapshot.priceUpdatedAt > 0
    && now >= snapshot.priceUpdatedAt - 5_000 && now - snapshot.priceUpdatedAt <= 35_000;
  const action = primaryAction(displayedState, symbol, ru);
  const ActionIcon = action.icon;

  const actionNode =
    action.kind === "terminal" ? (
      <Link
        to="/terminal/$symbol"
        params={{ symbol }}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[10px] font-semibold text-primary-foreground"
      >
        <ActionIcon className="size-3" /> {action.label}
      </Link>
    ) : action.kind === "risk" ? (
      <Link
        to="/risk"
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[10px] font-semibold text-primary-foreground"
      >
        <ActionIcon className="size-3" /> {action.label}
      </Link>
    ) : action.kind === "eye" ? (
      <Link
        to="/gods-eye"
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[10px] font-semibold text-primary-foreground"
      >
        <ActionIcon className="size-3" /> {action.label}
      </Link>
    ) : (
      <Link
        to="/ai"
        search={{ q: action.q }}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[10px] font-semibold text-primary-foreground"
      >
        <ActionIcon className="size-3" /> {action.label}
      </Link>
    );

  return (
    <section className="veto-market-command-strip border-b border-white/[.06] bg-black/80 px-3 py-2 backdrop-blur-xl sm:px-5 lg:px-7">
      <div className="mx-auto flex max-w-[1800px] items-center gap-3">
        <div className="veto-market-command-strip__asset relative flex h-9 shrink-0 items-center gap-2 rounded-lg border border-white/[.08] bg-white/[.025] px-2.5">
          <AssetMark symbol={symbol} size={22} />
          <strong className="text-xs">{symbol}</strong>
          <ChevronDown className="size-3 text-muted-foreground" />
          <select
            aria-label={ru ? "Активный актив" : "Active asset"}
            value={symbol}
            onChange={(event) => setSymbol(event.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            {symbols.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span
              className={`text-sm font-semibold tracking-[-.02em] ${stateTone(displayedState)}`}
            >
              {compactState(displayedState, ru)}
            </span>
            {quoteVisible ? (
              <span className="font-mono text-[11px] text-foreground/85">
                {new Intl.NumberFormat("en-US", {
                  style: "currency",
                  currency: "USD",
                  maximumFractionDigits: snapshot.price! >= 1000 ? 0 : 2,
                }).format(snapshot.price!)}
              </span>
            ) : null}
            {quoteVisible && !quoteCurrent ? <span className="text-[10px] text-[#ddbc92]">{ru ? "котировка не LIVE" : "quote not live"}</span> : null}
            {decisionCurrent && snapshot.confidence != null ? (
              <span className="text-[10px] text-muted-foreground">
                {ru ? "confidence" : "confidence"} {Math.round(snapshot.confidence)}/100
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
            {(decisionCurrent ? snapshot.nextTrigger : null) ??
              (ru
                ? "VETO продолжает переоценку при каждом подтверждённом изменении evidence."
                : "VETO re-evaluates on every verified evidence change.")}
          </p>
        </div>

        <div className="hidden items-center gap-1.5 xl:flex">
          <EvidenceBadge
            label={quoteCurrent ? "PRICE LIVE" : "PRICE NOT CURRENT"}
            observedAt={snapshot.priceUpdatedAt}
            live={quoteCurrent}
          />
          <EvidenceBadge
            label={decisionCurrent && snapshot.modelVersion ? "MODEL LIVE" : "DECISION NOT CURRENT"}
            observedAt={snapshot.updatedAt || null}
            live={decisionCurrent}
          />
          {decisionCurrent && snapshot.safetyScore != null ? (
            <span className="inline-flex h-6 items-center rounded-full border border-white/[.08] bg-white/[.025] px-2 font-mono text-[9px] text-foreground/80">
              SAFETY {Math.round(snapshot.safetyScore)}/100
            </span>
          ) : null}
        </div>

        <div className="hidden shrink-0 sm:block">{actionNode}</div>
      </div>
    </section>
  );
}
