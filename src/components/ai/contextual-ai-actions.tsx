import { Brain, History, ShieldQuestion, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useVetoLive } from "@/data/intelligence/use-veto-live";
import { useActiveAsset } from "@/lib/active-asset-context";
import { useI18n } from "@/lib/i18n";

export function ContextualAiActions() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { symbol } = useActiveAsset();
  const { snapshot } = useVetoLive(symbol);

  const prompts = [
    {
      icon: Brain,
      label: ru ? "Почему это решение?" : "Why this decision?",
      q: ru
        ? `Почему VETO сейчас показывает ${snapshot.state} по ${symbol}? Разложи только по текущему verified evidence и укажи 3 главных фактора.`
        : `Why is VETO showing ${snapshot.state} for ${symbol} right now? Use current verified evidence only and identify the top 3 drivers.`,
    },
    {
      icon: Sparkles,
      label: ru ? "Что должно измениться?" : "What must change?",
      q: ru
        ? `Что конкретно должно измениться в текущем evidence по ${symbol}, чтобы решение VETO изменилось? Не придумывай отсутствующие данные.`
        : `What specifically must change in current ${symbol} evidence for the VETO decision to change? Do not invent missing data.`,
    },
    {
      icon: History,
      label: ru ? "Что изменилось?" : "What changed?",
      q: ru
        ? `Что изменилось в VETO evidence и decision state по ${symbol} за последнее доступное окно? Покажи только подтверждённые изменения.`
        : `What changed in VETO evidence and decision state for ${symbol} over the latest available window? Show verified changes only.`,
    },
    {
      icon: ShieldQuestion,
      label: ru ? "Объяснить риск" : "Explain risk",
      q: ru
        ? `Объясни текущий risk/safety context по ${symbol} простыми словами: что блокирует капитал, что улучшает картину и что VETO сейчас не знает.`
        : `Explain the current risk/safety context for ${symbol} simply: what blocks capital, what improves the picture, and what VETO does not currently know.`,
    },
  ];

  return (
    <section className="contextual-copilot rounded-2xl border border-white/[.07] bg-white/[.018] p-3 sm:p-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="veto-eyebrow">VETO AI / CONTEXTUAL COPILOT</div>
          <p className="mt-1 text-[10px] leading-5 text-muted-foreground">
            {ru
              ? `Вопросы автоматически привязаны к ${symbol} и текущему decision state.`
              : `Prompts are automatically grounded in ${symbol} and the current decision state.`}
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {prompts.map(({ icon: Icon, label, q }) => (
            <Link
              key={label}
              to="/ai"
              search={{ q }}
              className="group inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/[.08] bg-black/25 px-3 text-[10px] font-semibold text-foreground/85 transition hover:border-primary/25 hover:bg-primary/[.04] hover:text-foreground"
            >
              <Icon className="size-3.5 shrink-0 text-primary" />
              <span>{label}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
