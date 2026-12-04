import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BrainCircuit, Check, DatabaseZap, Layers3, ShieldCheck, Sparkles, Users } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { VetoChartsMembership } from "@/components/charts/veto-charts-membership";
import { useI18n } from "@/lib/i18n";
import { PlanAccessBadge } from "@/components/system/plan-access-badge";

export const Route = createFileRoute("/pricing")({
  head: () => import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? {} : ({
    meta: import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true"
      ? [
        { title: "VETO Charts — Membership · Free, Plus, Pro" },
        { name: "description", content: "Explore VETO Charts membership: free chart research and proposed Plus, Pro, Founding and Research plans. Paid enrollment is not yet open." },
      ]
      : [
        { title: "Pricing — VETO" },
        { name: "description", content: "VETO plans for live market intelligence, private decision governance, portfolio-aware risk, controlled execution and decision memory." },
      ],
  }),
  component: VetoPricingByProduct,
});

function VetoPricingByProduct(){
  return import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"]==="true"
    ? <VetoChartsMembership/> : <PricingPage/>;
}

function PricingPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const plans = [
    {
      name: "PUBLIC",
      price: "$0",
      cadence: ru ? "навсегда" : "forever",
      headline: ru ? "Смотрите рынок до того, как рисковать капиталом." : "See the market before you risk capital.",
      detail: ru ? "Публичный VETO LIVE и Market Safety без подключения торгового аккаунта." : "Public VETO LIVE and Market Safety without connecting a trading account.",
      cta: ru ? "Открыть VETO LIVE" : "Open VETO LIVE",
      to: "/live" as const,
      featured: false,
      items: ru ? ["BTC LIVE decision", "Market Safety", "Короткое объяснение", "Session Decision Timeline"] : ["BTC LIVE decision", "Market Safety", "Short reasoning", "Session Decision Timeline"],
    },
    {
      name: "MY VETO PRO",
      price: "$99",
      cadence: ru ? "/ 30 дней · launch price" : "/ 30 days · launch price",
      headline: ru ? "От наблюдения — к полной личной системе решений." : "Move from watching the market to your own decision system.",
      detail: ru ? "Персональные решения, анализ риска портфеля, история решений и управляемые бумажные эксперименты. Доступ зависит от подтверждённой подписки и готовности источников." : "Personal decision review, portfolio risk, decision history and controlled paper experiments; access depends on a verified subscription and source readiness.",
      cta: ru ? "Условия VETO PRO" : "View VETO PRO terms",
      to: "/checkout" as const,
      featured: true,
      items: ru ? ["Все бесплатные рынки и исследования", "Более глубокое объяснение решений", "Личные правила ограничения риска", "Проверка риска всего портфеля", "История личных решений", "Контролируемые бумажные эксперименты"] : ["All public market data and research", "Deeper decision explanations", "Personal risk limits", "Portfolio-wide risk checks", "Personal decision history", "Governed paper experiments"],
    },
    {
      name: "DESK",
      price: ru ? "По запросу" : "Custom",
      cadence: ru ? "для команд" : "for teams",
      headline: ru ? "Единый слой управления капиталом для профессиональной команды." : "A shared capital-governance layer for professional workflows.",
      detail: ru ? "Общие политики, evidence review, decision lineage и несколько операторов." : "Common policy, reviewable evidence and decision lineage across multiple operators.",
      cta: ru ? "Начать с My VETO" : "Start with My VETO",
      to: "/auth" as const,
      featured: false,
      items: ru ? ["Всё из Pro", "Shared governance", "Desk review workflows", "Decision lineage", "Multi-operator architecture", "Deployment review"] : ["Everything in Pro", "Shared governance model", "Desk-level review workflows", "Decision lineage", "Multi-operator architecture", "Deployment and data review"],
    },
  ];

  return (
    <main className="veto-pricing-page min-h-screen bg-[#050608] text-foreground">
      <PublicNav />
      <section className="mx-auto max-w-[1500px] px-5 py-16 sm:px-8 lg:py-24">
        <div className="max-w-4xl">
          <div className="veto-eyebrow">VETO / COMMERCIAL ACCESS</div>
          <div className="mt-5"><PlanAccessBadge/></div>
          <h1 className="veto-section-title mt-6 text-[clamp(3.2rem,7vw,7rem)] font-semibold">{ru ? "Платите за более качественные решения, а не за ещё больше сигналов." : "Pay for better capital decisions, not more alerts."}</h1>
          <p className="mt-6 max-w-3xl text-sm leading-7 text-muted-foreground sm:text-base">{ru ? "VETO не продаёт обещание доходности и не сводится к firewall. Это decision intelligence система, которая соединяет live market context, risk governance, portfolio-aware admission, контролируемое исполнение и обучение на outcomes." : "VETO is not a signal subscription and does not promise returns. It is a decision-intelligence system combining live market context, risk governance, portfolio-aware admission, controlled execution and outcome learning."}</p>
          <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold">
            <Link to="/live" className="inline-flex items-center gap-2 text-primary">{ru ? "Сначала посмотреть VETO LIVE" : "Watch VETO LIVE first"} <ArrowRight className="size-4"/></Link>
            <Link to="/faq" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground">FAQ <ArrowRight className="size-4"/></Link>
          </div>
        </div>

        <div className="mt-12 grid gap-4 xl:grid-cols-3">
          {plans.map((plan) => <Plan key={plan.name} {...plan} />)}
        </div>

        <section className="mt-12 rounded-[1.5rem] border border-white/10 bg-white/[.02] p-5 sm:p-8" aria-label={ru?"Что бесплатно и за что платить":"Free vs paid access"}>
          <div className="max-w-3xl">
            <div className="veto-eyebrow">PUBLIC VS PRO / PRODUCT ACCESS</div>
            <h2 className="mt-3 text-2xl font-bold tracking-[-.045em] sm:text-4xl">{ru?"Бесплатно — понять рынок. Платно — применить VETO к своим решениям.":"Free to understand markets. Paid for personalized decision control."}</h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">{ru?"Публичные рыночные наблюдения, научные исследования и базовые объяснения остаются доступными без подписки. Для персональных инструментов нужна подтверждённая подписка; часть возможностей зависит от источников и может быть временно недоступна.":"Public observations, published research and basic explanations remain available without payment. Personal workflows require verified access; individual capabilities may depend on connected sources."}</p>
          </div>
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-white/10 p-5"><strong className="text-lg text-white">PUBLIC · $0</strong><p className="mt-2 text-sm leading-7 text-muted-foreground">{ru?"Рынки, VETO NOW, базовые сигналы безопасности, публичная Академия, данные и опубликованные исследования.":"Markets, VETO NOW, public safety context, Academy, published datasets and research."}</p><Link to="/live" className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[#ffa58f]">{ru?"Посмотреть бесплатно":"Explore free"}<ArrowRight className="size-4"/></Link></div>
            <div className="rounded-xl border border-[#ff876c]/25 bg-[#ff7355]/[.045] p-5"><strong className="text-lg text-white">MY VETO PRO · $99 / 30 DAYS</strong><p className="mt-2 text-sm leading-7 text-muted-foreground">{ru?"Персональный портфельный контекст, правила риска, архив решений, расширенные доказательства и контролируемая бумажная торговля — после подтверждения доступа.":"Personal portfolio context, risk policy, decision memory, detailed evidence and governed paper workflows after verified access."}</p><Link to="/checkout" className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[#ffa58f]">{ru?"Проверить возможность подключения":"Check enrollment availability"}<ArrowRight className="size-4"/></Link></div>
          </div>
          <p className="mt-5 text-xs leading-6 text-[#bbc4cd]">{ru?"Важно: наличие приватного кабинета ещё не означает активную платную подписку. Оплата может быть недоступна до проверки платёжного провайдера.":"A registered workspace is not the same as an active paid subscription. Checkout may be unavailable until merchant configuration has been verified."}</p>
        </section>

        <section className="mt-20 grid gap-5 lg:grid-cols-[.8fr_1.2fr] lg:items-start">
          <div>
            <div className="veto-eyebrow">WHY VETO EXISTS</div>
            <h2 className="veto-section-title mt-5 text-4xl font-semibold sm:text-5xl">{ru ? "ChatGPT может объяснить сделку. TradingView покажет график. Но ни один из них не является вашей политикой капитала." : "ChatGPT can explain a trade. TradingView can show a chart. Neither is your capital policy."}</h2>
            <Link to="/why-veto" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary">{ru ? "Сравнить workflow" : "Compare the workflows"} <ArrowRight className="size-4"/></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Difference icon={BrainCircuit} title={ru ? "Не ответ чата" : "Not a chat answer"} text={ru ? "VETO оценивает market, execution и portfolio evidence до выдачи состояния решения." : "VETO evaluates deterministic market, execution and portfolio evidence before producing a decision state."} />
            <Difference icon={Layers3} title={ru ? "Не ещё один dashboard" : "Not another dashboard"} text={ru ? "Продукт закрывает полный цикл: observe → understand → decide → execute → review → learn." : "The product closes the full loop: observe → understand → decide → execute → review → learn."} />
            <Difference icon={ShieldCheck} title={ru ? "Может сказать нет" : "Can say no"} text={ru ? "Hard governors могут заблокировать сделку даже при сильном directional evidence." : "Hard governors can block a trade even when directional evidence looks attractive."} />
            <Difference icon={DatabaseZap} title={ru ? "Создаёт память решений" : "Builds decision memory"} text={ru ? "Тезис до сделки и последующий outcome становятся датасетом качества решений." : "The frozen thesis and later outcome become a dataset for reviewing decision quality over time."} />
          </div>
        </section>

        <section className="mt-20 rounded-[1.7rem] border border-white/[.08] bg-[radial-gradient(circle_at_80%_10%,rgba(255,85,61,.10),transparent_25rem),linear-gradient(145deg,rgba(15,18,22,.94),rgba(7,9,11,.98))] p-6 sm:p-9">
          <div className="grid gap-7 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <div className="veto-eyebrow">START WITH THE VERDICT</div>
              <h2 className="mt-5 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">{ru ? "Сначала посмотрите, как VETO принимает решение по BTC. Потом платите." : "Watch how VETO decides on BTC first. Pay only after you see the value."}</h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{ru ? "Live остаётся публичным доказательством intelligence-слоя. PRO открывает deep evidence, портфельный контекст, Decision Memory, alerts и VETO Agent для governed paper execution." : "Live remains the public proof of the intelligence layer. PRO unlocks deep evidence, portfolio context, Decision Memory, alerts and VETO Agent for governed paper execution."}</p>
            </div>
            <Link to="/checkout" className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">{ru ? "VETO PRO · условия подключения" : "VETO PRO · enrollment details"} <Sparkles className="size-4"/></Link>
          </div>
        </section>

        <div className="mt-8 text-[10px] leading-5 text-muted-foreground">{ru ? "Launch price. Крипто-платежи обрабатываются через NOWPayments после подключения merchant API/IPN ключей. VETO — decision-support и risk-governance software, а не обещание доходности." : "Launch price. Crypto payments are processed through NOWPayments once merchant API/IPN keys are configured. VETO provides decision-support and risk-governance software, not investment advice or guaranteed performance."}</div>
      </section>
    </main>
  );
}

function Plan({ name, price, cadence, headline, detail, cta, to, featured, items }: { name:string; price:string; cadence:string; headline:string; detail:string; cta:string; to:"/live"|"/checkout"|"/auth"; featured:boolean; items:string[] }) {
  return <article className={`relative rounded-[1.5rem] border p-5 sm:p-6 ${featured ? "border-primary/28 bg-primary/[.045] shadow-[0_28px_90px_rgba(255,85,61,.08)]" : "border-white/[.075] bg-white/[.018]"}`}>
    {featured ? <div className="absolute right-5 top-5 rounded-full border border-primary/20 bg-primary/[.08] px-2.5 py-1 text-[8px] font-bold tracking-[.14em] text-primary">RECOMMENDED</div> : null}
    <div className="text-[10px] font-bold tracking-[.18em] text-muted-foreground">{name}</div>
    <div className="mt-7 flex items-end gap-2"><div className="num text-5xl font-semibold tracking-[-.055em]">{price}</div><div className="pb-1 text-[10px] text-muted-foreground">{cadence}</div></div>
    <h3 className="mt-6 text-xl font-semibold tracking-[-.025em]">{headline}</h3>
    <p className="mt-3 min-h-16 text-xs leading-5 text-muted-foreground">{detail}</p>
    <div className="mt-6 space-y-2.5">{items.map(item => <div key={item} className="flex items-start gap-2 text-xs"><Check className="mt-0.5 size-3.5 shrink-0 text-pos"/><span>{item}</span></div>)}</div>
    <Link to={to} className={`mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold ${featured ? "bg-primary text-primary-foreground" : "border border-white/[.09] bg-white/[.025]"}`}>{cta}<ArrowRight className="size-3.5"/></Link>
  </article>;
}

function Difference({ icon: Icon, title, text }: { icon: typeof Users; title: string; text: string }) {
  return <div className="rounded-2xl border border-white/[.07] bg-white/[.018] p-5"><span className="grid size-10 place-items-center rounded-xl border border-primary/15 bg-primary/[.045] text-primary"><Icon className="size-4"/></span><div className="mt-5 text-sm font-semibold">{title}</div><p className="mt-2 text-[11px] leading-5 text-muted-foreground">{text}</p></div>;
}