import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Database,
  FlaskConical,
  GitBranch,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { FrontierCommandCenter } from "@/components/research/frontier-command-center";
import { useI18n } from "@/lib/i18n";
import {
  FRONTIER_PUBLICATION as PUBLICATION,
  frontierAllInconclusive,
  frontierBrierDeltaLabel,
  frontierIntervalIncludesZero,
  type FrontierAsset,
} from "@/data/research-frontier";

export const Route = createFileRoute("/research")({
  head: () => ({
    meta: [
      { title: "Financial Frontier — VETO × Margaryan Labs | Research & Evidence" },
      {
        name: "description",
        content: "Explore Project Zero research: published methodology, exploratory BTC/ETH/SOL market experiments, negative results, falsification standards and clear limits. No investment advice or claimed alpha.",
      },
      { property: "og:title", content: "VETO Financial Frontier — Project Zero" },
    ],
  }),
  component: FinancialFrontier,
});

const SECTIONS = [
  { id: "command-center", en: "Research OS", ru: "Научная система" },
  { id: "discoveries", en: "Findings", ru: "Результаты" },
  { id: "experiments", en: "Experiments", ru: "Эксперименты" },
  { id: "method", en: "Method", ru: "Методология" },
  { id: "boundaries", en: "Governance", ru: "Контроль" },
] as const;

function FinancialFrontier() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [selected, setSelected] = useState<FrontierAsset>("BTCUSDT");
  const observation = PUBLICATION.observations.find((o) => o.symbol === selected) ?? PUBLICATION.observations[0];
  const intervalIncludesZero = frontierIntervalIncludesZero(observation.descriptiveCi);

  return (
    <main className="min-h-screen min-w-0 overflow-x-clip bg-[#050607] text-[#f2f2ef]">
      <PublicNav />
      <div className="relative isolate overflow-hidden border-b border-white/[.075]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_86%_0%,rgba(255,85,61,.14),transparent_36%),radial-gradient(ellipse_at_16%_92%,rgba(130,130,150,.06),transparent_40%)]" />
        <div className="mx-auto max-w-[1560px] px-4 pb-12 pt-9 sm:px-8 sm:pb-16 sm:pt-14 lg:pt-20">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[.22em] text-[#ff6652]">MARGARYAN LABS / RESEARCH DIVISION</span>
            <span className="rounded-full border border-[#efb96f]/25 bg-[#efb96f]/[.06] px-3 py-1.5 text-[10px] font-semibold tracking-[.11em] text-[#efc187]">EXPLORATORY · RESEARCH ONLY</span>
          </div>
          <div className="grid items-end gap-10 pt-9 lg:grid-cols-[1.2fr_.8fr]">
            <div className="min-w-0">
              <div className="mb-6 flex items-center gap-3">
                <div className="grid size-12 place-items-center rounded-xl border border-[#ff553d]/35 bg-[#ff553d]/[.07]">
                  <FlaskConical className="size-5 text-[#ff6652]" />
                </div>
                <div className="font-mono text-[10px] tracking-[.17em] text-white/55">
                  FINANCIAL FRONTIER <span className="text-[#ff6652]">/</span> PROJECT ZERO
                </div>
              </div>
              <h1 className="max-w-[870px] text-[clamp(3.1rem,7vw,7.7rem)] font-semibold leading-[.93] tracking-[-.072em]">
                {ru ? <>Исследовать.<br /><span className="text-white/30">Проверять.</span><br />Опровергать.</> : <>Question.<br /><span className="text-white/30">Test.</span><br />Challenge.</>}
              </h1>
              <p className="mt-7 max-w-[670px] text-sm leading-7 text-white/65 sm:text-base sm:leading-8">
                {ru
                  ? "Финансовая научная лаборатория Margaryan Labs внутри экосистемы VETO. Мы исследуем рыночные закономерности, формализуем гипотезы и публикуем результаты — включая те, которые не подтвердились."
                  : "Margaryan Labs' financial research program within the VETO ecosystem. We study market structure, formulate falsifiable hypotheses and publish outcomes — including ideas that fail."}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a href="#discoveries" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#ff553d] px-5 py-3 text-sm font-semibold text-[#190604] transition hover:bg-[#ff735e]">
                  {ru ? "Результаты исследования" : "Explore the evidence"}
                  <ArrowRight className="size-4" />
                </a>
                <a href="#method" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/[.14] bg-white/[.03] px-5 py-3 text-sm font-semibold hover:border-white/[.27] hover:bg-white/[.07]">
                  {ru ? "Как мы исследуем" : "How the research works"}
                  <ArrowUpRight className="size-4" />
                </a>
              </div>
            </div>

            <section aria-label="Research evidence passport" className="relative min-w-0 overflow-hidden rounded-[1.5rem] border border-white/[.10] bg-[linear-gradient(142deg,rgba(27,29,33,.9),rgba(7,8,10,.97))] p-5 shadow-[0_28px_75px_rgba(0,0,0,.3)] sm:p-7">
              <div aria-hidden="true" className="absolute -right-32 -top-32 size-80 rounded-full border border-[#ff553d]/20" />
              <div aria-hidden="true" className="absolute -right-20 -top-20 size-56 rounded-full border border-white/[.055]" />
              <div className="relative flex items-center justify-between gap-4">
                <span className="font-mono text-[10px] tracking-[.16em] text-white/55">RESEARCH EVIDENCE PASSPORT</span>
                <span className="size-2 rounded-full bg-[#efb96f]" aria-hidden="true" />
              </div>
              <div className="relative mt-9 grid grid-cols-2 gap-x-5 gap-y-7">
                <EvidenceStat value="E1 / E1a" label={ru ? "Направления" : "Research tracks"} />
                <EvidenceStat value="3" label={ru ? "Проверенные активы" : "Assets examined"} />
                <EvidenceStat value="0" label={ru ? "Доказанных открытий" : "Verified discoveries"} accent />
                <EvidenceStat value="BLOCKED" label={ru ? "Допуск в VETO" : "VETO admission"} small />
              </div>
              <div className="relative mt-8 border-t border-white/[.11] pt-5">
                <p className="font-mono text-[10px] leading-6 tracking-[.08em] text-white/55">
                  SNAPSHOT: {PUBLICATION.publishedOn} · {PUBLICATION.paperId}<br />
                  {ru ? "Не live-поток · Нет автономных запусков 24/7" : "Not a live feed · No continuously running 24/7 agents"}
                </p>
              </div>
            </section>
          </div>
        </div>
      </div>

      <div className="sticky top-[116px] z-20 border-b border-white/[.07] bg-[#070809]/95 backdrop-blur-xl sm:top-[72px] lg:top-[72px]">
        <nav className="mx-auto flex max-w-[1560px] gap-1 overflow-x-auto px-4 py-2 sm:px-8" aria-label={ru ? "Разделы исследований" : "Research sections"}>
          {SECTIONS.map((item, index) => (
            <a key={item.id} href={`#${item.id}`} className="flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 text-[11px] font-semibold text-white/65 transition hover:bg-white/[.05] hover:text-white">
              <span className="font-mono text-[#ff6652]">{String(index + 1).padStart(2, "0")}</span>{ru ? item.ru : item.en}
            </a>
          ))}
        </nav>
      </div>

      <div className="mx-auto max-w-[1560px] px-4 pb-24 sm:px-8">
        <FrontierCommandCenter ru={ru} />
        <section id="discoveries" className="scroll-mt-48 border-b border-white/[.08] py-14 sm:py-20">
          <SectionTitle eyebrow="01 / PUBLIC RESEARCH DATA" title={ru ? "Результаты, а не обещания." : "Evidence, not promises."}
            description={ru
              ? "Открыто показываем результаты E1a — даже когда они не подтверждают нашу идею. Данные ниже — зафиксированная публикация от 10 октября 2026 года, а не обновляемые показатели."
              : "Our E1a observations are visible even when they fail to support the thesis. These are the numbers of a dated October 10, 2026 publication, not continuously refreshed metrics."} />
          <div className="mt-9 grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
            <div className="min-w-0 rounded-2xl border border-white/[.09] bg-[#0d0f11] p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-[10px] tracking-[.13em] text-white/50">P04 / EXPLORATORY</span>
                <span className="rounded-md border border-[#efb96f]/30 bg-[#efb96f]/[.07] px-2.5 py-1.5 text-[10px] text-[#efc187]">{ru ? "Вывод не подтверждён" : "Inconclusive"}</span>
              </div>
              <h3 className="mt-6 text-xl font-semibold tracking-[-.035em]">{ru ? "Помогает ли поток агрессивных покупок прогнозировать риск?" : "Does aggressive-flow data improve risk prediction?"}</h3>
              <p className="mt-4 text-xs leading-6 text-white/55">
                {ru ? "Мы сравниваем базовую модель волатильности и расширенную модель с агрегированным taker-flow. Меньшая ошибка Brier — лучше, но улучшение само по себе не доказывает устойчивую закономерность."
                  : "A volatility baseline versus a model enriched with aggregate taker-flow. Lower Brier error is better, but a single improvement cannot establish a reliable edge."}
              </p>
              <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label={ru ? "Выбор актива" : "Select asset"}>
                {PUBLICATION.observations.map((o) => (
                  <button key={o.symbol} type="button" role="tab" aria-selected={selected === o.symbol} onClick={() => setSelected(o.symbol)}
                    className={`min-h-11 rounded-lg border px-3 py-2 font-mono text-[11px] font-semibold transition ${selected === o.symbol ? "border-[#ff553d]/50 bg-[#ff553d]/[.1] text-[#ff7665]" : "border-white/[.10] text-white/55 hover:bg-white/[.06]"}`}>
                    {o.symbol.replace("USDT", "")}
                  </button>
                ))}
              </div>
              <div className="mt-7 grid grid-cols-2 gap-4 border-t border-white/[.09] pt-6">
                <EvidenceStat value={observation.baselineBrier.toFixed(6)} label="Baseline Brier" small />
                <EvidenceStat value={observation.extendedBrier.toFixed(6)} label="Extended Brier" small />
              </div>
              <div className="mt-6 rounded-xl border border-white/[.09] bg-black/30 p-4">
                <div className="text-[10px] font-semibold uppercase tracking-[.15em] text-white/55">Δ Brier · EXTENDED − BASELINE</div>
                <div className={`mt-2 font-mono text-3xl font-semibold ${observation.delta > 0 ? "text-[#ff958d]" : "text-[#a6e7c5]"}`}>
                  {frontierBrierDeltaLabel(observation.delta)}
                </div>
                <div className="mt-2 text-[11px] leading-5 text-white/55">
                  {intervalIncludesZero
                    ? (ru ? "Интервал включает ноль — убедимого преимущества нет." : "Interval includes zero — no defensible predictive advantage.")
                    : (ru ? "Требуется независимая проверка." : "Independent confirmation required.")}
                </div>
              </div>
            </div>

            <div className="min-w-0 rounded-2xl border border-white/[.09] bg-[linear-gradient(155deg,#151719,#0b0c0e)] p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[.16em] text-white/50">UNCERTAINTY WINDOW / DESCRIPTIVE 95% CI</div>
                  <h3 className="mt-3 text-lg font-semibold">{ru ? "Отдельные активы ≠ независимые доказательства" : "Three assets ≠ independent replication"}</h3>
                </div>
                <GitBranch className="size-5 text-[#ff6652]" />
              </div>
              <div className="mt-10 space-y-9">
                {PUBLICATION.observations.map((o) => (
                  <ConfidenceInterval key={o.symbol} observation={o} selected={selected === o.symbol} onSelect={() => setSelected(o.symbol)} />
                ))}
              </div>
              <div className="mt-11 flex items-start gap-3 border-t border-white/[.08] pt-5">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[#efb96f]" />
                <p className="text-xs leading-6 text-white/55">{ru
                  ? "Все три интервала включают ноль. Это исследовательская диагностика на исторической выборке, а не доказательство прибыли, причинности или независимой репликации."
                  : "All three intervals include zero. This is an exploratory historical diagnostic, not evidence of profitability, causality or independent replication."}</p>
              </div>
            </div>
          </div>
          <div className="mt-5 overflow-x-auto rounded-2xl border border-white/[.09]">
            <table className="w-full min-w-[650px] text-left text-xs">
              <caption className="sr-only">{ru ? "Результаты проверки модели по активам" : "Model comparison by asset"}</caption>
              <thead className="bg-white/[.035] font-mono text-[10px] uppercase tracking-[.08em] text-white/55">
                <tr><th className="px-5 py-4">Asset</th><th className="px-4 py-4">Test</th><th className="px-4 py-4">Baseline</th><th className="px-4 py-4">Extended</th><th className="px-4 py-4">Δ Brier</th><th className="px-4 py-4">{ru ? "Статус" : "Verdict"}</th></tr>
              </thead>
              <tbody className="divide-y divide-white/[.07]">
                {PUBLICATION.observations.map((o) => <tr key={o.symbol} className="hover:bg-white/[.025]">
                  <th scope="row" className="px-5 py-4 font-mono text-white">{o.symbol}</th>
                  <td className="px-4 py-4 font-mono text-white/65">{o.positiveTestEvents}/{o.testObservations}</td>
                  <td className="px-4 py-4 font-mono text-white/65">{o.baselineBrier.toFixed(6)}</td>
                  <td className="px-4 py-4 font-mono text-white/65">{o.extendedBrier.toFixed(6)}</td>
                  <td className="px-4 py-4 font-mono text-white">{frontierBrierDeltaLabel(o.delta)}</td>
                  <td className="px-4 py-4 text-[#efc187]">{ru ? "Неубедительно" : "Inconclusive"}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs leading-6 text-white/45">
            {ru
              ? "Источник: Binance USD-M, закрытые 15-минутные свечи. 1 000 баров на актив; 193 тестовых наблюдения. Первичные CSV и точные хеши этого P04-прогона не опубликованы, поэтому цифры следует считать предварительными."
              : "Source: Binance USD-M, closed 15-minute bars. 1,000 bars per asset; 193 test observations. Raw CSVs and exact run hashes for P04 were not archived publicly, so the figures must remain provisional."}
          </p>
        </section>

        <section id="experiments" className="scroll-mt-48 border-b border-white/[.08] py-14 sm:py-20">
          <SectionTitle eyebrow="02 / RESEARCH REGISTRY" title={ru ? "Научные направления." : "The experimental frontier."}
            description={ru ? "Мы разделяем исполненный эксперимент, математический прототип и гипотезу, для которой пока недостаточно данных."
              : "Executed experiments, mathematical prototypes and hypotheses awaiting real data are different states — and are treated differently."} />
          <div className="mt-9 grid gap-4 md:grid-cols-2">
            {PUBLICATION.experiments.map((exp, index) => (
              <article key={exp.id} className="relative flex min-h-[310px] min-w-0 flex-col rounded-2xl border border-white/[.08] bg-white/[.018] p-6 sm:p-7">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-[#ff6652]">{exp.id}</span><span className="font-mono text-xs text-white/35">0{index + 1}</span>
                </div>
                <h3 className="mt-8 text-2xl font-semibold tracking-[-.04em]">{ru ? exp.subjectRu : exp.subjectEn}</h3>
                <p className="mt-4 text-sm leading-7 text-white/65">{ru ? exp.descriptionRu : exp.descriptionEn}</p>
                <div className="mt-auto pt-8">
                  <div className="mb-3 flex items-center gap-2"><span className="size-1.5 rounded-full bg-[#efb96f]" /><span className="font-mono text-[10px] uppercase tracking-[.09em] text-[#efc187]">
                    {index === 0 ? (ru ? "Ожидает исторического L2" : "Historical L2 required") : (ru ? "Предварительно · без подтверждения" : "Exploratory · unconfirmed")}
                  </span></div>
                  <p className="border-t border-white/[.08] pt-4 text-xs leading-6 text-white/45">{ru ? exp.constraintRu : exp.constraintEn}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="method" className="scroll-mt-48 border-b border-white/[.08] py-14 sm:py-20">
          <SectionTitle eyebrow="03 / SCIENTIFIC METHOD" title={ru ? "ИИ может создавать гипотезы. Не доказательства." : "AI can propose. Evidence must decide."}
            description={ru ? "Project Zero использует разделённые исследовательские роли и программные проверки. Автономность ограничена протоколами, данными и научным контролем."
              : "Project Zero uses separated scientific functions and executable checks. Autonomy stays bounded by protocols, observations and scientific review."} />
          <div className="mt-9 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { n: "01", en: "Discover", ru: "Исследовать", enText: "Find anomalies, open questions and competing explanations.", ruText: "Искать аномалии, научные вопросы и конкурирующие объяснения." },
              { n: "02", en: "Formalize", ru: "Формализовать", enText: "Define variables, a null hypothesis and conditions for rejection.", ruText: "Определить переменные, нулевую гипотезу и критерии опровержения." },
              { n: "03", en: "Experiment", ru: "Эксперимент", enText: "Use point-in-time data, frozen settings, chronological validation.", ruText: "Использовать данные без заглядывания в будущее и хронологические проверки." },
              { n: "04", en: "Falsify", ru: "Опровергать", enText: "Challenge apparent effects with negative controls and external replication.", ruText: "Проверять результаты отрицательными контролями и независимой репликацией." },
            ].map((step) => (
              <div key={step.n} className="min-w-0 rounded-xl border border-white/[.08] bg-[#0e1012] p-5 sm:p-6">
                <div className="flex items-center justify-between"><span className="font-mono text-[11px] text-[#ff6652]">{step.n} / 04</span><div className="h-px w-8 bg-[#ff553d]/60" /></div>
                <h3 className="mt-10 text-xl font-semibold">{ru ? step.ru : step.en}</h3>
                <p className="mt-3 text-xs leading-6 text-white/50">{ru ? step.ruText : step.enText}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-col gap-4 rounded-2xl border border-white/[.09] bg-[linear-gradient(100deg,rgba(255,85,61,.055),transparent_65%)] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div><div className="font-mono text-[10px] tracking-[.13em] text-[#ff6652]">DOCUMENTATION / SNAPSHOT</div>
              <h3 className="mt-2 text-lg font-semibold">{ru ? "Методология Project Zero — 10.10.2026" : "Project Zero methods — October 10, 2026"}</h3>
              <p className="mt-2 max-w-xl text-xs leading-6 text-white/50">{ru ? "Честное описание выборки, критериев проверки, ограничений и открытых вопросов."
                : "Study design, sample, rejection criteria, limitations and unresolved questions."}</p>
            </div>
            <a href="/research/financial-frontier-report-2026-10-10.md" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-xs font-semibold hover:border-white/40">
              <BookOpen className="size-4" />{ru ? "Открыть отчёт" : "Read the report"} <ArrowUpRight className="size-3.5" />
            </a>
          </div>
        </section>

        <section id="boundaries" className="scroll-mt-48 py-14 sm:py-20">
          <SectionTitle eyebrow="04 / INDEPENDENT GOVERNANCE" title={ru ? "Наука отдельно. Сделки отдельно." : "Discovery does not authorize capital."}
            description={ru ? "Никакая модель, гипотеза или научная публикация не получает права на автоматическое исполнение сделки. Даже статистически интересный результат должен пройти самостоятельные проверки VETO."
              : "No theory, backtest or publication can independently authorize a trade. Even statistically interesting findings must pass VETO's separate model, risk and execution governance."} />
          <div className="mt-9 grid gap-4 lg:grid-cols-3">
            <Policy icon={ShieldCheck} title={ru ? "Нет автоматических сделок" : "No trade authority"} text={ru ? "Исследовательский движок не подключён к разрешению сделок и средствам пользователей." : "Research modules cannot authorize execution, access capital or bypass the decision firewall."} />
            <Policy icon={Database} title={ru ? "Верифицируемые источники" : "Evidence lineage"} text={ru ? "Для научных выводов нужны полный архив, происхождение данных, проверяемый код и воспроизводимые результаты." : "Claims need recorded source lineage, complete archives, reproducible code and fresh independent evaluation."} />
            <Policy icon={FlaskConical} title={ru ? "Проверяем отрицательные результаты" : "Negative results matter"} text={ru ? "Отсутствие эффекта — тоже результат. Мы не выдаём случайные корреляции за открытия." : "A failed hypothesis is informative; a good-looking backtest is not automatically a discovery."} />
          </div>
          <div className="mt-9 flex flex-wrap items-center justify-between gap-5 border-t border-white/[.09] pt-8">
            <div className="max-w-2xl text-xs leading-6 text-white/45">{ru
              ? "Публичный исследовательский обзор. Не является торговым сигналом, советом инвестировать или доказательством доходности. Обновления публикуются отдельно после научной проверки."
              : "Public research overview, not a trading signal, investment advice or proof of profitable performance. Updates require documented scientific review."}</div>
            <div className="flex flex-wrap gap-3">
              <Link to="/academy" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/[.13] px-4 py-2 text-xs font-semibold text-white hover:bg-white/[.05]">
                {ru ? "VETO Academy" : "VETO Academy"} <ArrowRight className="size-4" />
              </Link>
              <Link to="/live" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#ff553d] px-4 py-2 text-xs font-semibold text-[#190604] hover:bg-[#ff735e]">
                {ru ? "Посмотреть VETO" : "See VETO Now"} <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function EvidenceStat({ value, label, accent = false, small = false }: { value: string; label: string; accent?: boolean; small?: boolean }) {
  return <div className="min-w-0"><div className={`break-words font-mono font-semibold tracking-[-.055em] ${small ? "text-[clamp(1rem,2.1vw,1.45rem)]" : "text-[clamp(1.65rem,2.8vw,2.45rem)]"} ${accent ? "text-[#ff6652]" : "text-white"}`}>{value}</div>
    <div className="mt-2 text-[10px] uppercase leading-5 tracking-[.1em] text-white/45">{label}</div></div>;
}

function SectionTitle({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="grid gap-4 lg:grid-cols-[1.1fr_.9fr] lg:items-end">
    <div><div className="font-mono text-[10px] font-semibold tracking-[.2em] text-[#ff6652]">{eyebrow}</div>
      <h2 className="mt-4 max-w-3xl text-[clamp(2rem,4.3vw,4.4rem)] font-semibold leading-[1.03] tracking-[-.065em]">{title}</h2></div>
    <p className="max-w-2xl text-sm leading-7 text-white/55 lg:justify-self-end">{description}</p>
  </div>;
}

function ConfidenceInterval({ observation, selected, onSelect }: { observation: typeof PUBLICATION.observations[number]; selected: boolean; onSelect: () => void }) {
  const domainMin = -0.006;
  const domainMax = 0.006;
  const pct = (x: number) => `${Math.min(100, Math.max(0, (x - domainMin) / (domainMax - domainMin) * 100))}%`;
  const [low, high] = observation.descriptiveCi;
  return <button type="button" onClick={onSelect} aria-pressed={selected} className="block w-full min-w-0 rounded-lg px-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ff553d]">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <span className={`font-mono text-xs font-semibold ${selected ? "text-white" : "text-white/70"}`}>{observation.symbol}</span>
      <span className="font-mono text-[11px] text-white/50">[{frontierBrierDeltaLabel(low)}, {frontierBrierDeltaLabel(high)}]</span>
    </div>
    <div className="relative h-6" role="img" aria-label={`${observation.symbol}: descriptive confidence interval from ${low} to ${high}, zero included`}>
      <div className="absolute top-3 h-px w-full bg-white/[.11]" />
      <div className="absolute bottom-0 top-0 left-1/2 w-px bg-white/35" />
      <div className={`absolute top-[10px] h-[5px] rounded-full ${selected ? "bg-[#ff553d]" : "bg-[#bf8e86]"}`} style={{ left: pct(low), width: `calc(${pct(high)} - ${pct(low)})` }} />
      <span className="absolute top-[6px] size-3 rounded-full border-2 border-[#070809] bg-white" style={{ left: pct(observation.delta), transform: "translateX(-50%)" }} />
    </div>
    <div className="mt-1 flex justify-between font-mono text-[10px] text-white/30"><span>−0.006</span><span>0</span><span>+0.006</span></div>
  </button>;
}

function Policy({ icon: Icon, title, text }: { icon: typeof ShieldCheck; title: string; text: string }) {
  return <div className="rounded-2xl border border-white/[.08] bg-white/[.018] p-6 sm:p-7">
    <div className="grid size-11 place-items-center rounded-xl border border-[#ff553d]/20 bg-[#ff553d]/[.045] text-[#ff6652]"><Icon className="size-5" /></div>
    <h3 className="mt-6 text-lg font-semibold">{title}</h3><p className="mt-3 text-xs leading-6 text-white/55">{text}</p>
  </div>;
}
