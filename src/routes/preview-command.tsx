import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Eye, ShieldAlert } from "lucide-react";
import { DecisionWorkspace } from "@/components/command/decision-experience";
import { UnifiedAssetScope } from "@/components/system/unified-asset-scope";
import { useI18n } from "@/lib/i18n";
import "@/components/command/my-veto-command-v3.css";
import "@/components/command/command-first-fold-premium.css";
import "@/components/command/command-review-lenses.css";
import "@/components/command/command-workspace-mobile.css";

/**
 * Render-only isolated review route.
 * Exists exclusively on preview/veto-command-render-20261102, never on main
 * or the working UX PR. Does not bypass the protected /app route.
 */
export const Route = createFileRoute("/preview-command")({
  head: () => ({
    meta: [{ title: "VETO Command Center 2.0 — Independent Design Review" }],
  }),
  component: CommandPreview,
});

function CommandPreview() {
  const { locale } = useI18n();
  const ru = locale === "ru";

  return (
    <div className="veto-client-shell min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-[1600px] px-3 pb-16 pt-5 sm:px-6 lg:px-9">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#11171c] px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/35 bg-primary/10 text-lg font-bold text-primary">V</span>
            <div className="min-w-0">
              <strong className="block text-xs font-semibold tracking-[.14em] text-foreground">VETO / COMMAND CENTER 2.0</strong>
              <span className="mt-1 block text-[11px] text-muted-foreground">
                {ru ? "Независимый просмотр интерфейса · Render" : "Independent UI review · Render"}
              </span>
            </div>
          </div>
          <Link to="/markets" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/15 px-3 text-xs font-medium">
            {ru ? "Публичные рынки" : "Public markets"} <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </header>

        <aside role="status" className="mb-4 flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[.045] px-4 py-3 text-xs leading-6 text-muted-foreground">
          <ShieldAlert size={17} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
          <span>
            {ru
              ? "Предпросмотр дизайна без приватной сессии, Supabase и торговых полномочий. Статус решения может быть «НЕТ LIVE»; это корректное отображение отсутствующих источников, а не ошибка интерфейса. Рабочий /app остаётся защищён."
              : "Visual review without a private session, Supabase or trade authority. NO LIVE decision is an expected source-unavailable state, not a fabricated signal. The original /app remains protected."}
          </span>
        </aside>

        <main className="decision-command-page veto-ds-command-layout my-veto-command-v3 space-y-5">
          <header className="veto-terminal-intro veto-terminal-intro--command">
            <div className="veto-terminal-intro__copy">
              <span className="veto-terminal-intro__eyebrow">VETO / DECISION COMMAND</span>
              <div className="veto-terminal-intro__heading">
                {ru ? "Решение · риск · доказательства" : "Decision · risk · evidence"}
              </div>
              <p>
                {ru
                  ? "Один актив, одна проверяемая цепочка: наблюдение → допуск → ограничения."
                  : "One asset, one verifiable chain: observation → admission → controls."}
              </p>
            </div>
            <Link to="/eye" className="veto-terminal-intro__action">
              <Eye size={16} aria-hidden="true" />
              {ru ? "Публичный VETO Eye" : "Public VETO Eye"}
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </header>
          <UnifiedAssetScope compact />
          <section id="veto-decision-current" className="veto-ds-command-section">
            <DecisionWorkspace />
          </section>
          <footer className="rounded-xl border border-white/10 px-4 py-4 text-xs leading-6 text-muted-foreground">
            {ru
              ? "Это отдельный просмотр действующих React-компонентов новой версии. Защищённые действия, счёт, заявки и реальные сделки недоступны. Никакие решения не моделируются."
              : "Isolated preview of the real updated React components. Private accounts, orders and real trading are unavailable. No decisions are simulated."}
          </footer>
        </main>
      </div>
    </div>
  );
}
