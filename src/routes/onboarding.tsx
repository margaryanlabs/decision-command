import { VetoChartsGettingStarted } from "@/components/charts/support/veto-charts-getting-started";
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Bot, Check, Crosshair, Eye, SlidersHorizontal } from "lucide-react";
import { Wordmark } from "@/components/shared/logo";
import { DEFAULT_RISK_RULES, saveRiskRules, type RiskRule } from "@/domain/risk-rules";
import { cn } from "@/lib/utils";
import { trackProductEvent } from "@/lib/product-analytics";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/onboarding")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: [
      { title: "Set up VETO — Decision Command" },
      {
        name: "description",
        content: "Configure risk policy, reach your first VETO decision, then expand into portfolio context, governed paper execution and decision memory.",
      },
      { property: "og:title", content: "Set up VETO — Decision Command" },
    ],
  }),
  component: import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? VetoChartsGettingStarted : Onboarding,
});

type RiskPreset = "CONSERVATIVE" | "BALANCED" | "ACTIVE";

type Step = {
  key: "style" | "risk" | "focus";
  kicker: string;
  title: string;
  hint: string;
  options: { id: string; title: string; detail: string }[];
};

const STEPS: Step[] = [
  {
    key: "style",
    kicker: "01 / TRADING MODE",
    title: "How do you usually make decisions?",
    hint: "This is profile context only. VETO will learn behavior from observed account history once you connect it.",
    options: [
      { id: "SCALPER", title: "Scalper", detail: "Seconds to minutes · execution-sensitive" },
      { id: "INTRADAY", title: "Intraday", detail: "Minutes to hours · session risk matters" },
      { id: "SWING", title: "Swing", detail: "Hours to days · structure and portfolio overlap matter" },
      { id: "POSITION", title: "Position", detail: "Days to weeks · concentration and regime matter" },
    ],
  },
  {
    key: "risk",
    kicker: "02 / RISK POLICY",
    title: "Choose the starting risk policy.",
    hint: "These limits are saved into Risk Rules immediately. You can edit every rule later.",
    options: [
      { id: "CONSERVATIVE", title: "Conservative", detail: "0.5% position risk · 3× leverage · 2% daily loss boundary" },
      { id: "BALANCED", title: "Balanced", detail: "1.0% position risk · 5× leverage · 3% daily loss boundary" },
      { id: "ACTIVE", title: "Active", detail: "2.0% position risk · 8× leverage · 5% daily loss boundary" },
    ],
  },
  {
    key: "focus",
    kicker: "03 / DECISION WEAKNESS",
    title: "What should VETO make hardest for you to ignore?",
    hint: "This preference is stored as profile context; actual behavioral evidence comes from fills and outcomes.",
    options: [
      { id: "OVERTRADING", title: "Overtrading", detail: "Session count, loss streaks and repeated low-quality decisions" },
      { id: "SIZING", title: "Position sizing", detail: "Risk-at-stop, leverage escalation and portfolio heat" },
      { id: "STOPS", title: "Moving stops", detail: "Invalidation discipline and risk expansion" },
      { id: "REVENGE", title: "Revenge trading", detail: "Loss streaks, drawdown and behavior drift" },
      { id: "ASYMMETRY", title: "Weak setups", detail: "Risk/reward, evidence coverage and execution context" },
    ],
  },
];

const PROFILE_KEY = "veto:onboarding-profile:v2";

const RU_STEPS: Step[] = [
  {
    key: "style",
    kicker: "01 / СТИЛЬ ТОРГОВЛИ",
    title: "Как вы обычно принимаете решения?",
    hint: "Это только контекст профиля. VETO изучит реальное поведение по истории аккаунта после подключения.",
    options: [
      { id: "SCALPER", title: "Скальпинг", detail: "Секунды–минуты · важна точность исполнения" },
      { id: "INTRADAY", title: "Интрадей", detail: "Минуты–часы · важен риск сессии" },
      { id: "SWING", title: "Свинг", detail: "Часы–дни · важны структура и пересечение с портфелем" },
      { id: "POSITION", title: "Позиционная", detail: "Дни–недели · важны концентрация и режим рынка" },
    ],
  },
  {
    key: "risk",
    kicker: "02 / РИСК-ПОЛИТИКА",
    title: "Выберите стартовую риск-политику.",
    hint: "Эти лимиты сразу сохраняются в правила риска. Их можно изменить позже.",
    options: [
      { id: "CONSERVATIVE", title: "Консервативная", detail: "0,5% риска на позицию · плечо 3× · дневной лимит убытка 2%" },
      { id: "BALANCED", title: "Сбалансированная", detail: "1,0% риска на позицию · плечо 5× · дневной лимит убытка 3%" },
      { id: "ACTIVE", title: "Активная", detail: "2,0% риска на позицию · плечо 8× · дневной лимит убытка 5%" },
    ],
  },
  {
    key: "focus",
    kicker: "03 / СЛАБОЕ МЕСТО В РЕШЕНИЯХ",
    title: "Что VETO должен не дать вам проигнорировать?",
    hint: "Это предпочтение профиля; реальное поведенческое evidence появится только из исполнений и результатов.",
    options: [
      { id: "OVERTRADING", title: "Избыточные сделки", detail: "Число сделок за сессию, серия убытков и повтор слабых решений" },
      { id: "SIZING", title: "Размер позиции", detail: "Риск до стопа, рост плеча и нагрузка на портфель" },
      { id: "STOPS", title: "Перенос стопов", detail: "Дисциплина отмены идеи и расширение риска" },
      { id: "REVENGE", title: "Реванш-трейдинг", detail: "Серия убытков, просадка и изменение поведения" },
      { id: "ASYMMETRY", title: "Слабые сетапы", detail: "Риск/доходность, покрытие evidence и условия исполнения" },
    ],
  },
];

function riskPresetLabel(value: RiskPreset, ru: boolean) {
  if (!ru) return value;
  return value === "CONSERVATIVE" ? "КОНСЕРВАТИВНАЯ" : value === "BALANCED" ? "СБАЛАНСИРОВАННАЯ" : "АКТИВНАЯ";
}

function riskRuleLabel(key: string, ru: boolean) {
  if (!ru) return key.replace(/([A-Z])/g, " $1");
  const labels: Record<string, string> = {
    maxDailyDrawdown: "Дневной лимит убытка",
    maxPositionRisk: "Риск на позицию",
    maxLeverage: "Максимальное плечо",
    maxPortfolioHeat: "Нагрузка на портфель",
    maxTradesPerDay: "Сделок в день",
    minRiskReward: "Мин. риск/доходность",
  };
  return labels[key] ?? key;
}


function riskPresetRules(preset: RiskPreset): RiskRule[] {
  const values = {
    CONSERVATIVE: { maxDailyDrawdown: 2, maxPositionRisk: 0.5, maxLeverage: 3, maxPortfolioHeat: 3, maxTradesPerDay: 6, minRiskReward: 2 },
    BALANCED: { maxDailyDrawdown: 3, maxPositionRisk: 1, maxLeverage: 5, maxPortfolioHeat: 5, maxTradesPerDay: 8, minRiskReward: 1.5 },
    ACTIVE: { maxDailyDrawdown: 5, maxPositionRisk: 2, maxLeverage: 8, maxPortfolioHeat: 8, maxTradesPerDay: 12, minRiskReward: 1.25 },
  }[preset];

  return DEFAULT_RISK_RULES.map((rule) => ({ ...rule, value: values[rule.key] }));
}

function persistProfile(picks: Record<string, string>) {
  if (typeof window === "undefined") return;
  const risk = (picks["risk"] ?? "BALANCED") as RiskPreset;
  saveRiskRules(riskPresetRules(risk));
  window.localStorage.setItem(PROFILE_KEY, JSON.stringify({
    style: picks["style"] ?? null,
    risk,
    focus: picks["focus"] ?? null,
    completedAt: Date.now(),
    version: 2,
  }));
}

function Onboarding() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<Record<string, string>>({ risk: "BALANCED" });
  const displaySteps = ru ? RU_STEPS : STEPS;
  const current = displaySteps[step]!;
  const last = step === STEPS.length - 1;
  const selected = picks[current.key];
  const completion = Math.round(((step + 1) / STEPS.length) * 100);
  const selectedRisk = (picks["risk"] ?? "BALANCED") as RiskPreset;
  const previewRules = useMemo(() => riskPresetRules(selectedRisk), [selectedRisk]);
  const commit = (next: "decision" | "portfolio" | "markets") => {
    persistProfile(picks);
    trackProductEvent("policy_complete", {
      risk: selectedRisk,
      style: picks["style"] ?? null,
      focus: picks["focus"] ?? null,
      next,
    });
  };

  return (
    <main className="veto-onboarding-page relative min-h-screen overflow-hidden bg-background px-4 py-8 sm:px-6 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_72%_5%,rgba(255,85,61,.08),transparent_30%),linear-gradient(rgba(255,255,255,.012)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.012)_1px,transparent_1px)] bg-[size:auto,64px_64px,64px_64px]" />
      <div className="relative mx-auto grid min-h-[calc(100vh-4rem)] w-full max-w-6xl overflow-hidden rounded-[1.8rem] border border-white/[.08] bg-[#07090b]/96 shadow-[0_30px_120px_rgba(0,0,0,.38)] lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="flex min-w-0 flex-col p-5 sm:p-8 lg:p-10">
          <div className="flex items-center justify-between gap-4">
            <Wordmark />
            <span className="rounded-full border border-white/[.08] bg-white/[.025] px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[.14em] text-muted-foreground">{ru ? "Настройка на основе evidence" : "Evidence-first setup"}</span>
          </div>

          <div className="mt-10 flex gap-1.5" aria-label={`${completion}% complete`}>
            {STEPS.map((_, index) => <span key={index} className={cn("h-1 flex-1 rounded-full transition-colors", index <= step ? "bg-primary" : "bg-white/[.06]")} />)}
          </div>

          <div className="mt-10 max-w-2xl">
            <div className="veto-kicker">{current.kicker}</div>
            <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-[-.045em] sm:text-4xl">{current.title}</h1>
            <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground">{current.hint}</p>
          </div>

          <div className="mt-7 grid gap-2">
            {current.options.map((option) => {
              const active = selected === option.id;
              return (
                <button key={option.id} type="button" onClick={() => setPicks((value) => ({ ...value, [current.key]: option.id }))} aria-pressed={active}
                  className={cn("group flex items-center gap-4 rounded-2xl border p-4 text-left transition-all", active ? "border-primary/35 bg-primary/[.075] shadow-[inset_2px_0_0_var(--primary)]" : "border-white/[.07] bg-white/[.018] hover:border-white/[.13] hover:bg-white/[.03]")}> 
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl border", active ? "border-primary/25 bg-primary/[.1] text-primary" : "border-white/[.07] bg-black/20 text-muted-foreground")}>{active ? <Check className="size-4" /> : <span className="size-1.5 rounded-full bg-current" />}</span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{option.title}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{option.detail}</span></span>
                </button>
              );
            })}
          </div>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-9">
            <button type="button" onClick={() => setStep((value) => Math.max(0, value - 1))} disabled={step === 0} className="text-xs font-medium text-muted-foreground transition hover:text-foreground disabled:opacity-30">{ru ? "Назад" : "Back"}</button>
            {last ? (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Link to="/account" onClick={() => { commit("portfolio"); trackProductEvent("portfolio_connect_start", { source: "onboarding" }); }} className="inline-flex items-center gap-2 rounded-xl border border-white/[.09] bg-white/[.025] px-4 py-3 text-xs font-semibold text-muted-foreground transition hover:border-white/[.15] hover:text-foreground">{ru ? "Подключить портфель" : "Connect portfolio"}</Link>
                <Link to="/terminal/$symbol" params={{ symbol: "BTC" }} onClick={() => { commit("decision"); trackProductEvent("first_decision_start", { symbol: "BTC", source: "onboarding" }); }} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-xs font-semibold text-primary-foreground shadow-[0_14px_40px_rgba(255,85,61,.14)]">
                  {ru ? "Открыть первое решение BTC" : "Run first BTC decision"} <Crosshair className="size-3.5" />
                </Link>
              </div>
            ) : (
              <button type="button" disabled={!selected} onClick={() => setStep((value) => Math.min(STEPS.length - 1, value + 1))} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-35">{ru ? "Продолжить" : "Continue"} <ArrowRight className="size-3.5" /></button>
            )}
          </div>

          <Link to="/markets" onClick={() => { commit("markets"); trackProductEvent("public_market_continue", { source: "onboarding" }); }} className="mt-5 text-center text-[10px] text-muted-foreground transition hover:text-foreground">{ru ? "Продолжить только с публичными рыночными данными" : "Continue with public market evidence only"}</Link>
        </section>

        <aside className="border-t border-white/[.07] bg-white/[.018] p-5 sm:p-7 lg:border-l lg:border-t-0">
          <div className="veto-kicker">{ru ? "ЧТО БУДЕТ ДАЛЬШЕ" : "WHAT HAPPENS NEXT"}</div>
          <div className="mt-5 space-y-3">
            <Proof icon={<SlidersHorizontal className="size-4" />} title={ru ? "1. Политика становится реальной" : "1. Policy becomes real"} detail={ru ? "Выбранная политика задаёт лимиты риска, плеча, нагрузки, сессии и асимметрии." : "Your selected policy becomes the actual max-risk, leverage, heat, session and asymmetry rules."} />
            <Proof icon={<Crosshair className="size-4" />} title={ru ? "2. Увидите первый вердикт" : "2. See the first verdict"} detail={ru ? "Откройте BTC и увидите, как evidence рынка, неопределённость и риск-политика формируют допуск к капиталу." : "Open BTC immediately and see how market evidence, uncertainty and your risk policy combine into capital admission."} />
            <Proof icon={<Eye className="size-4" />} title={ru ? "3. Добавите личный контекст позже" : "3. Add private context later"} detail={ru ? "Read-only подключение сможет добавить позиции, исполнения, базовую модель поведения и проверки портфеля — после знакомства с основным продуктом." : "A read-only connection can add positions, fills, behavior baseline and portfolio-aware checks after you understand the core product."} />
            <Proof icon={<Bot className="size-4" />} title={ru ? "4. VETO Agent получает только доказанную власть" : "4. VETO Agent earns authority"} detail={ru ? "Paper execution доступен только после прохождения gates. Seed-фраза, приватный ключ и разрешение на вывод не требуются; Guarded Live остаётся заблокированным." : "Paper execution is available only after its gates pass. No seed phrase, private key or withdrawal permission is required; Guarded Live remains locked."} />
          </div>

          <div className="mt-6 rounded-2xl border border-white/[.07] bg-black/20 p-4">
            <div className="flex items-center justify-between gap-3"><div className="label-xs">{ru ? "ПРЕДПРОСМОТР ПОЛИТИКИ" : "POLICY PREVIEW"}</div><span className="text-[10px] font-semibold text-primary">{riskPresetLabel(selectedRisk, ru)}</span></div>
            <div className="mt-4 space-y-3">
              {previewRules.slice(0, 4).map((rule) => <div key={rule.key} className="flex items-center justify-between gap-4 text-xs"><span className="text-muted-foreground">{riskRuleLabel(rule.key, ru)}</span><span className="num font-semibold">{rule.value}{rule.key === "maxLeverage" ? "×" : "%"}</span></div>)}
            </div>
          </div>

          <p className="mt-5 text-[10px] leading-5 text-muted-foreground">{ru ? "Это границы контроля, а не цели прибыли и не торговая рекомендация. Их можно изменить или отключить позже в «Риске»." : "These are control boundaries, not profit targets or trading recommendations. You can edit or disable them later in Rules."}</p>
        </aside>
      </div>
    </main>
  );
}

function Proof({ icon, title, detail }: { icon: React.ReactNode; title: string; detail: string }) {
  return <div className="flex gap-3 rounded-xl border border-white/[.07] bg-black/15 p-3.5"><span className="grid size-9 shrink-0 place-items-center rounded-xl border border-primary/15 bg-primary/[.055] text-primary">{icon}</span><div><div className="text-xs font-semibold">{title}</div><p className="mt-1 text-[10px] leading-5 text-muted-foreground">{detail}</p></div></div>;
}