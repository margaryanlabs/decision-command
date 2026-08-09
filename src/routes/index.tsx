import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, Shield, Activity, Brain, Orbit, Crosshair, Gauge, Layers3, RadioTower, Languages } from "lucide-react";
import { Wordmark, VetoMark } from "@/components/shared/logo";
import { VetoSurface } from "@/components/shared/veto-surface";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "VETO — Trade the decision, not the impulse" }, { name: "description", content: "A live decision intelligence and behavioral risk operating system for crypto traders." }] }),
  component: Landing,
});

function Landing() {
  const { t, locale, setLocale } = useI18n();
  const pillars = [
    { icon: Orbit, title: t("marketState"), text: t("marketStateDesc") },
    { icon: Shield, title: t("riskLayer"), text: t("riskLayerDesc") },
    { icon: Brain, title: t("behaviorLayer"), text: t("behaviorLayerDesc") },
    { icon: Activity, title: t("outcomeLoop"), text: t("outcomeLoopDesc") },
  ];
  const steps = locale === "ru" ? [
    ["01", "Считать рынок", "Цена, funding, OI, momentum, order flow и ликвидность собираются в единый режим рынка."],
    ["02", "Проверить вас", "VETO сравнивает размер, плечо и частоту сделки с вашей собственной историей."],
    ["03", "Проверить портфель", "Новая позиция оценивается не сама по себе, а как изменение общей концентрации и риска."],
    ["04", "Зафиксировать решение", "Тезис, инвалидация и score сохраняются до исполнения — результат уже не может переписать качество решения."],
  ] : [
    ["01", "Read the market", "Price, funding, OI, momentum, order flow and liquidity collapse into one market regime."],
    ["02", "Check the trader", "VETO compares size, leverage and trade frequency with your own behavioral baseline."],
    ["03", "Check the portfolio", "A new position is judged by how it changes total concentration and risk, not in isolation."],
    ["04", "Freeze the decision", "Thesis, invalidation and score are stored before execution so outcome cannot rewrite decision quality."],
  ];
  const status = locale === "ru" ? [
    ["BTC", "$117,420", "+1.8%", "RISK-ON"],
    ["ETH", "$4,286", "+2.4%", "CONSTRUCTIVE"],
    ["SOL", "$194.82", "-0.7%", "SELECTIVE"],
    ["HYPE", "$48.16", "+3.1%", "CROWDED"],
  ] : [
    ["BTC", "$117,420", "+1.8%", "RISK-ON"],
    ["ETH", "$4,286", "+2.4%", "CONSTRUCTIVE"],
    ["SOL", "$194.82", "-0.7%", "SELECTIVE"],
    ["HYPE", "$48.16", "+3.1%", "CROWDED"],
  ];

  return <VetoSurface className="min-h-screen">
    <header className="mx-auto flex max-w-[1540px] items-center justify-between px-5 py-5 sm:px-8">
      <Wordmark size="md" />
      <div className="flex items-center gap-2">
        <button onClick={()=>setLocale(locale==="en"?"ru":"en")} className="flex h-10 items-center gap-2 rounded-xl border border-hairline bg-surface/70 px-3 text-[10px] font-semibold tracking-[.14em] text-muted-foreground transition hover:text-foreground"><Languages className="size-3.5"/>{locale.toUpperCase()}</button>
        <Link to="/command" className="hidden text-xs uppercase tracking-[.16em] text-muted-foreground transition hover:text-foreground md:block">{t("decisionCommand")}</Link>
        <Link to="/command" className="group flex items-center gap-2 rounded-xl border border-primary/30 bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_0_30px_rgba(255,77,55,.12)]">{locale==="ru"?"Войти в VETO":"Enter VETO"}<ArrowUpRight className="size-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></Link>
      </div>
    </header>

    <main className="mx-auto max-w-[1540px] px-5 pb-20 pt-8 sm:px-8 lg:pt-16">
      <section className="relative grid min-h-[700px] items-center gap-12 lg:grid-cols-[1.08fr_.92fr]">
        <div className="rise max-w-4xl">
          <div className="veto-kicker">DECISION INTELLIGENCE / LIVE RISK / BEHAVIOR</div>
          <h1 className="veto-display mt-5 text-[clamp(4.5rem,10vw,10rem)] font-semibold">VETO.</h1>
          <p className="mt-6 max-w-3xl text-[clamp(1.35rem,2.45vw,2.35rem)] leading-[1.03] text-foreground/88">{t("headline")}</p>
          <p className="mt-6 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">{t("landingSub")}</p>
          <div className="mt-9 flex flex-wrap gap-3"><Link to="/command" className="group rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-[0_10px_40px_rgba(255,77,55,.16)]">{t("openCommand")} <ArrowRight className="ml-2 inline size-4 transition group-hover:translate-x-0.5"/></Link><Link to="/account" className="rounded-xl border border-hairline bg-surface/70 px-5 py-3 text-sm font-medium backdrop-blur transition hover:bg-surface-2">{locale==="ru"?"Подключить read-only аккаунт":"Connect read-only account"}</Link></div>
          <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-[10px] uppercase tracking-[.14em] text-muted-foreground"><span className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-pos"/>{t("liveIntelligence")}</span><span>Hyperliquid</span><span>{locale==="ru"?"Без приватных ключей":"No private keys"}</span></div>
        </div>

        <div className="relative mx-auto w-full max-w-[700px] lg:mr-0">
          <div className="absolute inset-8 rounded-full bg-primary/[.065] blur-3xl" />
          <div className="relative aspect-square rounded-[2.4rem] border border-hairline bg-[#09090b]/84 p-5 shadow-[0_45px_140px_rgba(0,0,0,.48)] backdrop-blur-xl sm:p-8">
            <div className="absolute inset-0 rounded-[2.4rem] bg-[radial-gradient(circle_at_center,rgba(255,77,55,.08),transparent_48%)]" />
            <div className="absolute inset-[16%] rounded-full border border-primary/10"/><div className="absolute inset-[28%] rounded-full border border-hairline"/>
            <div className="relative flex h-full flex-col justify-between">
              <div className="flex items-center justify-between"><span className="veto-kicker">DECISION APERTURE</span><span className="num text-xs text-pos">LIVE / 38ms</span></div>
              <div className="mx-auto grid size-60 place-items-center rounded-full border border-primary/20 sm:size-80"><div className="grid size-40 place-items-center rounded-full border border-hairline bg-surface shadow-[inset_0_0_90px_rgba(255,77,55,.06)] sm:size-52"><VetoMark className="size-24 sm:size-32" /></div></div>
              <div className="grid grid-cols-3 gap-2 text-center"><div className="rounded-xl border border-hairline bg-surface/80 p-3"><div className="label-xs">Market</div><div className="num mt-1 text-xl">74</div></div><div className="rounded-xl border border-primary/20 bg-primary/[.055] p-3"><div className="label-xs">Decision</div><div className="num mt-1 text-xl text-primary">81</div></div><div className="rounded-xl border border-hairline bg-surface/80 p-3"><div className="label-xs">Behavior</div><div className="num mt-1 text-xl">62</div></div></div>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-6 overflow-hidden rounded-2xl border border-hairline bg-surface/50"><div className="flex items-center justify-between border-b border-hairline px-4 py-3"><div className="flex items-center gap-2"><RadioTower className="size-4 text-primary"/><span className="veto-kicker">LIVE MARKET TAPE</span></div><span className="num text-[10px] text-pos">FEED NORMAL</span></div><div className="grid md:grid-cols-4">{status.map((row,i)=><div key={row[0]} className={cn("flex items-center justify-between gap-4 px-4 py-4",i>0&&"border-t border-hairline md:border-l md:border-t-0")}><div><div className="font-semibold">{row[0]}</div><div className="num mt-1 text-xs text-muted-foreground">{row[1]}</div></div><div className="text-right"><div className={cn("num text-xs",String(row[2]).startsWith("-")?"text-neg":"text-pos")}>{row[2]}</div><div className="mt-1 text-[9px] tracking-[.12em] text-muted-foreground">{row[3]}</div></div></div>)}</div></section>

      <section className="mt-14 border-t border-hairline pt-9"><div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><div className="veto-kicker">THE SYSTEM</div><h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{locale==="ru"?"Одно решение. Четыре проверки одновременно.":"One decision. Four simultaneous checks."}</h2></div><span className="text-xs text-muted-foreground">{locale==="ru"?"Без предсказаний. Без хайпа. Только измеримый контекст.":"No predictions. No hype. Measurable context."}</span></div><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{pillars.map(({ icon: Icon, title, text }, i) => <div key={title} className="group rounded-2xl border border-hairline bg-surface/70 p-5 transition hover:-translate-y-0.5 hover:border-primary/25"><div className="flex items-center justify-between"><Icon className="size-4 text-primary"/><span className="num text-[10px] text-muted-foreground">0{i+1}</span></div><h3 className="mt-8 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p></div>)}</div></section>

      <section className="mt-16 grid gap-4 xl:grid-cols-[.8fr_1.2fr]"><div className="rounded-3xl border border-primary/18 bg-primary/[.04] p-6 sm:p-8"><div className="veto-kicker">VETO / SIGNATURE LOGIC</div><h2 className="mt-4 max-w-md text-3xl font-semibold tracking-tight">{locale==="ru"?"Прибыль не доказывает, что решение было хорошим.":"Profit does not prove the decision was good."}</h2><p className="mt-4 max-w-lg text-sm leading-7 text-muted-foreground">{locale==="ru"?"VETO фиксирует качество решения до исполнения и отдельно измеряет результат. Так удачная случайность не превращается в плохую привычку.":"VETO freezes decision quality before execution and scores outcome separately, so lucky mistakes do not become reinforced habits."}</p><div className="mt-8 grid grid-cols-2 gap-2"><div className="rounded-xl border border-pos/20 bg-pos/[.05] p-4"><div className="label-xs">GOOD DECISION</div><div className="mt-2 text-lg font-semibold text-pos">+ GOOD OUTCOME</div></div><div className="rounded-xl border border-warn/20 bg-warn/[.05] p-4"><div className="label-xs">GOOD DECISION</div><div className="mt-2 text-lg font-semibold text-warn">+ BAD OUTCOME</div></div><div className="rounded-xl border border-primary/20 bg-primary/[.04] p-4"><div className="label-xs">BAD DECISION</div><div className="mt-2 text-lg font-semibold text-primary">+ GOOD OUTCOME</div></div><div className="rounded-xl border border-neg/20 bg-neg/[.05] p-4"><div className="label-xs">BAD DECISION</div><div className="mt-2 text-lg font-semibold text-neg">+ BAD OUTCOME</div></div></div></div>
        <div className="rounded-3xl border border-hairline bg-[#09090b]/84 p-6 sm:p-8"><div className="veto-kicker">HOW VETO WORKS</div><div className="mt-6 space-y-3">{steps.map(([n,title,text])=><div key={n} className="grid gap-4 rounded-2xl border border-hairline bg-surface/65 p-4 sm:grid-cols-[54px_180px_1fr] sm:items-center"><span className="num text-xl text-primary">{n}</span><span className="font-semibold">{title}</span><span className="text-sm leading-6 text-muted-foreground">{text}</span></div>)}</div></div></section>

      <section className="mt-16 rounded-3xl border border-hairline bg-surface/55 p-6 sm:p-8"><div className="grid gap-8 lg:grid-cols-[.75fr_1.25fr] lg:items-center"><div><div className="veto-kicker">FROM SIGNAL TO DISCIPLINE</div><h2 className="mt-4 text-3xl font-semibold tracking-tight">{locale==="ru"?"Терминал, который умеет сказать «нет».":"A terminal capable of saying no."}</h2><p className="mt-4 text-sm leading-7 text-muted-foreground">{locale==="ru"?"Не блокировать трейдера, а заставлять решение пройти проверку. Если размер позиции, плечо, корреляция или поведение выходят за личный baseline — VETO создаёт осознанное трение до клика Execute.":"Not to control the trader, but to force the decision through a measurable gate. If size, leverage, correlation or behavior leave your baseline, VETO creates deliberate friction before execution."}</p><Link to="/command" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary">{t("openCommand")}<ArrowUpRight className="size-4"/></Link></div><div className="grid gap-3 sm:grid-cols-3"><div className="rounded-2xl border border-hairline bg-[#09090b] p-5"><Crosshair className="size-5 text-primary"/><div className="mt-8 label-xs">DECISION SCORE</div><div className="num mt-2 text-4xl">81</div><div className="mt-2 text-xs text-muted-foreground">{locale==="ru"?"структура + риск + поведение":"structure + risk + behavior"}</div></div><div className="rounded-2xl border border-hairline bg-[#09090b] p-5"><Gauge className="size-5 text-warn"/><div className="mt-8 label-xs">PORTFOLIO HEAT</div><div className="num mt-2 text-4xl">42%</div><div className="mt-2 text-xs text-muted-foreground">{locale==="ru"?"экспозиция под риском":"exposure under risk"}</div></div><div className="rounded-2xl border border-hairline bg-[#09090b] p-5"><Layers3 className="size-5 text-pos"/><div className="mt-8 label-xs">BASELINE</div><div className="num mt-2 text-4xl">HIGH</div><div className="mt-2 text-xs text-muted-foreground">{locale==="ru"?"персональная модель":"personal model"}</div></div></div></div></section>
    </main>

    <footer className="border-t border-hairline"><div className="mx-auto flex max-w-[1540px] flex-wrap items-center justify-between gap-3 px-5 py-8 text-xs text-muted-foreground sm:px-8"><span>VETO / Decision Intelligence</span><span>{locale==="ru"?"Read-only по умолчанию · Не инвестиционный совет":"Read-only by default · Not investment advice"}</span></div></footer>
  </VetoSurface>;
}
