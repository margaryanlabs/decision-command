import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BrainCircuit, Check, DatabaseZap, Layers3, ShieldCheck, Sparkles, Users } from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — VETO" },
      { name: "description", content: "VETO launch plans for public market intelligence, private decision governance and professional desk workflows." },
    ],
  }),
  component: PricingPage,
});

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
      headline: ru ? "От наблюдения — к личному decision firewall." : "Move from watching the market to your own decision firewall.",
      detail: ru ? "Полная история решений, deep evidence, alerts, личный риск-контроль и portfolio-aware admission." : "Full decision history, deep evidence, alerts, private risk policy and portfolio-aware admission.",
      cta: ru ? "Оплатить криптой" : "Pay with crypto",
      to: "/checkout" as const,
      featured: true,
      items: ru ? ["Всё из Public", "Full historical timeline", "Deep Evidence + Kronos", "Decision Alerts", "Private risk policy", "Decision Memory"] : ["Everything in Public", "Full historical timeline", "Deep Evidence + Kronos", "Decision Alerts", "Private risk policy", "Decision Memory"],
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
    <main className="min-h-screen bg-[#050608] text-foreground">
      <PublicNav />
      <section className="mx-auto max-w-[1500px] px-5 py-16 sm:px-8 lg:py-24">
        <div className="max-w-4xl">
          <div className="veto-eyebrow">VETO / COMMERCIAL ACCESS</div>
          <h1 className="veto-section-title mt-6 text-[clamp(3.2rem,7vw,7rem)] font-semibold">{ru ? "Платите за более качественные решения, а не за ещё больше сигналов." : "Pay for better capital decisions, not more alerts."}</h1>
          <p className="mt-6 max-w-3xl text-sm leading-7 text-muted-foreground sm:text-base">{ru ? "VETO не продаёт обещание доходности. Это слой принятия решений и риск-контроля до сделки: он может отказать во входе, объяснить причину и сохранить то, что было известно до результата." : "VETO is not a signal subscription and does not promise returns. It is a pre-trade decision and risk-governance layer that can refuse a trade, explain why, and preserve what was known before the outcome."}</p>
          <div className="mt-5 flex flex-wrap gap-4 text-sm font-semibold">
            <Link to="/live" className="inline-flex items-center gap-2 text-primary">{ru ? "Сначала посмотреть VETO LIVE" : "Watch VETO LIVE first"} <ArrowRight className="size-4"/></Link>
            <Link to="/faq" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground">FAQ <ArrowRight className="size-4"/></Link>
          </div>
        </div>

        <div className="mt-12 grid gap-4 xl:grid-cols-3">
          {plans.map((plan) => <Plan key={plan.name} {...plan} />)}
        </div>

        <section className="mt-20 grid gap-5 lg:grid-cols-[.8fr_1.2fr] lg:items-start">
          <div>
            <div className="veto-eyebrow">WHY VETO EXISTS</div>
            <h2 className="veto-section-title mt-5 text-4xl font-semibold sm:text-5xl">{ru ? "ChatGPT может объяснить сделку. TradingView покажет график. Но ни один из них не является вашей политикой капитала." : "ChatGPT can explain a trade. TradingView can show a chart. Neither is your capital policy."}</h2>
            <Link to="/why-veto" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary">{ru ? "Сравнить workflow" : "Compare the workflows"} <ArrowRight className="size-4"/></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Difference icon={BrainCircuit} title={ru ? "Не ответ чата" : "Not a chat answer"} text={ru ? "VETO оценивает market, execution и portfolio evidence до выдачи состояния решения." : "VETO evaluates deterministic market, execution and portfolio evidence before producing a decision state."} />
            <Difference icon={Layers3} title={ru ? "Не ещё один dashboard" : "Not another dashboard"} text={ru ? "Продукт построен вокруг admission: observe → interrogate → govern → remember." : "The product is organized around admission: observe → interrogate → govern → remember."} />
            <Difference icon={ShieldCheck} title={ru ? "Может сказать нет" : "Can say no"} text={ru ? "Hard governors могут заблокировать сделку даже при сильном directional evidence." : "Hard governors can block a trade even when directional evidence looks attractive."} />
            <Difference icon={DatabaseZap} title={ru ? "Создаёт память решений" : "Builds decision memory"} text={ru ? "Тезис до сделки и последующий outcome становятся датасетом качества решений." : "The frozen thesis and later outcome become a dataset for reviewing decision quality over time."} />
          </div>
        </section>

        <section className="mt-20 rounded-[1.7rem] border border-white/[.08] bg-[radial-gradient(circle_at_80%_10%,rgba(255,85,61,.10),transparent_25rem),linear-gradient(145deg,rgba(15,18,22,.94),rgba(7,9,11,.98))] p-6 sm:p-9">
          <div className="grid gap-7 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <div className="veto-eyebrow">START WITH THE VERDICT</div>
              <h2 className="mt-5 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">{ru ? "Сначала посмотрите, как VETO принимает решение по BTC. Потом платите." : "Watch how VETO decides on BTC first. Pay only after you see the value."}</h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{ru ? "Live остаётся публичным доказательством продукта. PRO открывает историю, deep evidence, alerts и персональный risk layer." : "Live remains the public proof of the product. PRO unlocks history, deep evidence, alerts and the private risk layer."}</p>
            </div>
            <Link to="/checkout" className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">{ru ? "VETO PRO · оплатить криптой" : "VETO PRO · pay with crypto"} <Sparkles className="size-4"/></Link>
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