import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  BellRing,
  Bitcoin,
  Check,
  ChevronRight,
  Clock3,
  Eye,
  Gauge,
  History,
  Languages,
  LockKeyhole,
  Radio,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { useVetoLive, type VetoLiveDecisionState } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/live")({
  head: () => ({
    meta: [
      { title: "VETO LIVE — The decision that never sleeps" },
      {
        name: "description",
        content: "Watch VETO continuously monitor Bitcoin and keep one evidence-backed market decision updated in real time.",
      },
      { property: "og:title", content: "VETO LIVE — Watch the decision" },
      { property: "og:description", content: "You cannot watch Bitcoin 24/7. VETO can." },
    ],
  }),
  component: VetoLivePage,
});

type Copy = ReturnType<typeof copyFor>;

function copyFor(ru: boolean) {
  return ru
    ? {
        public: "ПУБЛИЧНЫЙ BTC LIVE",
        hero: "Ты не можешь смотреть рынок 24/7. VETO может.",
        sub: "Один актив. Одно текущее решение. Оно меняется только тогда, когда меняется доказательная картина рынка.",
        watching: "VETO НАБЛЮДАЕТ",
        current: "ТЕКУЩЕЕ РЕШЕНИЕ",
        confidence: "Уверенность решения",
        unavailable: "Ожидаем подтверждённые live-данные",
        unavailableSub: "VETO не показывает выдуманный WAIT, ENTER или confidence. Решение появится только после свежих доверенных market + admission данных.",
        whyNow: "ПОЧЕМУ СЕЙЧАС",
        nextTrigger: "ЧТО ИЗМЕНИТ РЕШЕНИЕ",
        evidence: "ПОКРЫТИЕ EVIDENCE",
        safety: "MARKET SAFETY",
        updated: "Обновлено",
        live: "LIVE",
        waiting: "ОЖИДАНИЕ DATA",
        timeline: "DECISION TIMELINE",
        timelineSub: "Реальные изменения, которые VETO увидел с момента открытия этой вкладки.",
        noTimeline: "Timeline начнётся после первого подтверждённого live decision.",
        fullTimeline: "Полная история решения",
        fullTimelineSub: "Все переходы WAIT → ENTER → REDUCE → EXIT / VETO, confidence shifts и причины изменения решения.",
        unlockTimeline: "Открыть полный Timeline",
        proEvidence: "Deep Evidence",
        proEvidenceSub: "Какие системы изменили мнение: market structure, derivatives, macro, regime, model agreement и risk.",
        alerts: "Decision Alerts",
        alertsSub: "Уведомление именно когда решение изменилось — а не ещё один поток шумных сигналов.",
        assets: "Больше активов",
        assetsSub: "ETH, SOL и следующие рынки становятся отдельными живыми решениями.",
        plans: "Посмотреть доступ",
        free: "FREE",
        pro: "PRO",
        freeTitle: "Смотри BTC вживую",
        freeItems: ["Текущее BTC decision", "Короткое объяснение", "Next trigger", "Session timeline"],
        proTitle: "Понимай, как решение менялось",
        proItems: ["Full historical timeline", "Deep reasoning + evidence", "Decision-change alerts", "Другие активы и watchlist"],
        disclaimer: "VETO LIVE — система поддержки решений, а не обещание доходности и не персональная инвестиционная рекомендация. Публичный экран не знает ваш портфель и не имеет права исполнять сделки.",
        trust: "Не верь рекламному обещанию. Наблюдай за решением.",
        cta: "Смотреть BTC LIVE",
      }
    : {
        public: "PUBLIC BTC LIVE",
        hero: "You can’t watch the market 24/7. VETO can.",
        sub: "One asset. One current decision. It changes only when the market evidence changes enough to justify it.",
        watching: "VETO IS WATCHING",
        current: "CURRENT DECISION",
        confidence: "Decision confidence",
        unavailable: "Waiting for trusted live data",
        unavailableSub: "VETO will not fabricate WAIT, ENTER or confidence. A decision appears only when fresh market and admission evidence is trusted.",
        whyNow: "WHY NOW",
        nextTrigger: "WHAT CHANGES THE DECISION",
        evidence: "EVIDENCE COVERAGE",
        safety: "MARKET SAFETY",
        updated: "Updated",
        live: "LIVE",
        waiting: "AWAITING DATA",
        timeline: "DECISION TIMELINE",
        timelineSub: "Real changes VETO observed since you opened this tab.",
        noTimeline: "Timeline begins after the first trusted live decision.",
        fullTimeline: "Full decision history",
        fullTimelineSub: "Every WAIT → ENTER → REDUCE → EXIT / VETO transition, confidence shift and reason for the change.",
        unlockTimeline: "Unlock full Timeline",
        proEvidence: "Deep Evidence",
        proEvidenceSub: "See which systems changed the view: market structure, derivatives, macro, regime, model agreement and risk.",
        alerts: "Decision Alerts",
        alertsSub: "Get notified when the decision changes — not another stream of noisy signals.",
        assets: "More assets",
        assetsSub: "ETH, SOL and future markets become their own continuously updated decisions.",
        plans: "See access plans",
        free: "FREE",
        pro: "PRO",
        freeTitle: "Watch BTC live",
        freeItems: ["Current BTC decision", "Short explanation", "Next trigger", "Session timeline"],
        proTitle: "Understand how the decision evolved",
        proItems: ["Full historical timeline", "Deep reasoning + evidence", "Decision-change alerts", "More assets and watchlist"],
        disclaimer: "VETO LIVE is decision-support software, not a return promise or personalized investment recommendation. The public surface does not know your portfolio and has no execution authority.",
        trust: "Don’t trust the pitch. Watch the decision.",
        cta: "Watch BTC LIVE",
      };
}

const reasonCopy: Record<string, { en: string; ru: string }> = {
  LIVE_DATA_UNAVAILABLE: { en: "Trusted live evidence is not available yet.", ru: "Доверенные live-данные пока недоступны." },
  MARKET_SAFETY_BLOCK: { en: "Market safety conditions currently block directional admission.", ru: "Текущие условия Market Safety блокируют directional admission." },
  ADMISSION_CONFIRMED: { en: "Directional evidence cleared the current public market-admission gate.", ru: "Directional evidence прошло текущий публичный market-admission gate." },
  WAIT_FOR_CONFIRMATION: { en: "The evidence is not strong enough to justify changing the decision.", ru: "Evidence пока недостаточно сильное, чтобы оправдать изменение решения." },
  PRIVATE_PORTFOLIO_CONTEXT_REQUIRED: { en: "Public market evidence is visible; personal portfolio approval still requires My VETO.", ru: "Публичный market evidence виден, но персональное разрешение с учётом портфеля требует My VETO." },
  FORECAST_EDGE_UNOBSERVED: { en: "Forecast edge is not sufficiently observed yet.", ru: "Forecast edge пока недостаточно подтверждён." },
  EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE: { en: "Expected edge does not yet clear execution cost and the risk hurdle.", ru: "Ожидаемый edge пока не перекрывает стоимость исполнения и risk hurdle." },
  INCOMPLETE_INDEPENDENT_EVIDENCE: { en: "Independent evidence coverage is still incomplete.", ru: "Покрытие независимых evidence-семейств пока неполное." },
  DATA_QUALITY_OUTSIDE_BOUNDARY: { en: "Market-data quality is outside the trusted boundary.", ru: "Качество рыночных данных находится вне доверенной границы." },
  EVIDENCE_NOT_TIME_TRUSTED: { en: "Evidence is too old or time integrity is degraded.", ru: "Evidence устарело или нарушена временная целостность данных." },
};

const stateMeta: Record<VetoLiveDecisionState, { label: string; tone: string; dot: string }> = {
  ENTER_LONG: { label: "ENTER LONG", tone: "text-[#79e5b5]", dot: "bg-[#79e5b5]" },
  ENTER_SHORT: { label: "ENTER SHORT", tone: "text-[#ff8f7d]", dot: "bg-[#ff8f7d]" },
  WAIT: { label: "WAIT", tone: "text-[#e7c46d]", dot: "bg-[#e7c46d]" },
  VETO: { label: "VETO", tone: "text-[#ff684f]", dot: "bg-[#ff684f]" },
  UNAVAILABLE: { label: "—", tone: "text-white/45", dot: "bg-white/25" },
};

const money = (value: number | null, locale: string) =>
  value == null
    ? "—"
    : new Intl.NumberFormat(locale === "ru" ? "ru-RU" : "en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: value >= 1000 ? 0 : 2,
      }).format(value);

function ageLabel(timestamp: number, ru: boolean, now: number) {
  if (!timestamp) return "—";
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 5) return ru ? "только что" : "just now";
  if (seconds < 60) return ru ? `${seconds} сек назад` : `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  return ru ? `${minutes} мин назад` : `${minutes}m ago`;
}

function translateReason(code: string, ru: boolean) {
  const known = reasonCopy[code];
  if (known) return ru ? known.ru : known.en;
  if (code.includes(" ")) return code;
  return code.toLowerCase().replaceAll("_", " ");
}

function VetoLivePage() {
  const { locale, setLocale } = useI18n();
  const ru = locale === "ru";
  const c = copyFor(ru);
  const { snapshot, timeline } = useVetoLive("BTC");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const meta = stateMeta[snapshot.state];
  const reasons = useMemo(() => {
    const rows = snapshot.reasonCodes.length ? snapshot.reasonCodes : [snapshot.summaryCode];
    return rows.slice(0, 3).map((reason) => translateReason(reason, ru));
  }, [ru, snapshot.reasonCodes, snapshot.summaryCode]);

  return (
    <main className="min-h-screen overflow-hidden bg-[#040506] text-white selection:bg-primary/25">
      <PublicNav />

      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-[7%] top-[-18rem] size-[42rem] rounded-full bg-primary/[.055] blur-[120px]" />
        <div className="absolute right-[-18rem] top-[20rem] size-[42rem] rounded-full bg-[#2868ff]/[.035] blur-[130px]" />
      </div>

      <section className="relative mx-auto max-w-[1500px] px-5 pb-10 pt-10 sm:px-8 lg:pt-14">
        <div className="flex flex-col gap-8 border-b border-white/[.065] pb-10 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-4xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/[.08] bg-white/[.025] px-3 py-1.5 text-[10px] font-semibold tracking-[.15em] text-white/60">
                <Radio className="size-3 text-primary" /> VETO LIVE
              </span>
              <span className="text-[10px] font-semibold tracking-[.14em] text-white/35">{c.public}</span>
            </div>
            <h1 className="mt-7 max-w-4xl text-[clamp(2.9rem,6.7vw,6.8rem)] font-semibold leading-[.91] tracking-[-.065em]">
              {c.hero}
            </h1>
            <p className="mt-6 max-w-2xl text-sm leading-7 text-white/48 sm:text-base">{c.sub}</p>
          </div>
          <div className="flex items-center gap-2 self-start lg:self-end">
            <button
              type="button"
              onClick={() => setLocale(ru ? "en" : "ru")}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/[.08] bg-white/[.025] px-4 text-[10px] font-semibold tracking-[.12em] text-white/55 transition hover:border-white/[.16] hover:text-white"
            >
              <Languages className="size-4" /> {locale.toUpperCase()}
            </button>
            <Link to="/pricing" className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-xs font-semibold text-black transition hover:-translate-y-px">
              {c.plans} <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="relative mx-auto grid max-w-[1500px] gap-5 px-5 pb-16 sm:px-8 xl:grid-cols-[1.32fr_.68fr]">
        <div className="overflow-hidden rounded-[2rem] border border-white/[.085] bg-[linear-gradient(145deg,rgba(16,19,22,.92),rgba(6,8,10,.98))] shadow-[0_40px_140px_rgba(0,0,0,.45)]">
          <div className="border-b border-white/[.065] px-6 py-5 sm:px-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="grid size-12 place-items-center rounded-2xl border border-[#f7931a]/20 bg-[#f7931a]/[.07] text-[#f6a53a]">
                  <Bitcoin className="size-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 text-base font-semibold"><span>Bitcoin</span><span className="text-white/30">BTC / USD</span></div>
                  <div className="mt-1 font-mono text-sm text-white/55">{money(snapshot.price, locale)}</div>
                </div>
              </div>
              <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-semibold tracking-[.13em] ${snapshot.isLive ? "border-[#79e5b5]/20 bg-[#79e5b5]/[.055] text-[#8ce8bf]" : "border-white/[.08] bg-white/[.025] text-white/40"}`}>
                <span className={`size-1.5 rounded-full ${snapshot.isLive ? "animate-pulse bg-[#79e5b5]" : "bg-white/25"}`} />
                {snapshot.isLive ? c.live : c.waiting}
              </div>
            </div>
          </div>

          <div className="px-6 py-8 sm:px-8 sm:py-10">
            <div className="text-[10px] font-semibold tracking-[.16em] text-white/32">{c.current}</div>
            {snapshot.state === "UNAVAILABLE" ? (
              <div className="py-8 sm:py-12">
                <div className="flex items-center gap-3 text-3xl font-semibold tracking-[-.045em] sm:text-5xl">
                  <span className="size-3 rounded-full bg-white/25" /> {c.unavailable}
                </div>
                <p className="mt-5 max-w-2xl text-sm leading-7 text-white/45">{c.unavailableSub}</p>
                <div className="mt-6 inline-flex rounded-lg border border-white/[.065] bg-black/20 px-3 py-2 font-mono text-[10px] text-white/28">{snapshot.dataStatus}</div>
              </div>
            ) : (
              <div className="grid gap-8 py-6 lg:grid-cols-[1fr_auto] lg:items-end">
                <div>
                  <div className={`flex items-center gap-4 text-[clamp(4rem,10vw,9rem)] font-semibold leading-none tracking-[-.075em] ${meta.tone}`}>
                    <span className={`size-3 shrink-0 rounded-full ${meta.dot} shadow-[0_0_28px_currentColor] sm:size-4`} />
                    {meta.label}
                  </div>
                  <p className="mt-5 max-w-2xl text-base leading-7 text-white/64">{translateReason(snapshot.summaryCode, ru)}</p>
                </div>
                <div className="min-w-[190px] rounded-2xl border border-white/[.07] bg-black/20 p-5">
                  <div className="text-[9px] font-semibold tracking-[.14em] text-white/32">{c.confidence}</div>
                  <div className="mt-2 flex items-end gap-2"><span className="font-mono text-4xl font-semibold tracking-[-.05em]">{snapshot.confidence == null ? "—" : Math.round(snapshot.confidence)}</span><span className="pb-1 text-xs text-white/28">/ 100</span></div>
                  <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/[.06]"><div className="h-full rounded-full bg-white/65 transition-all duration-700" style={{ width: `${snapshot.confidence ?? 0}%` }} /></div>
                </div>
              </div>
            )}

            <div className="grid gap-3 border-t border-white/[.065] pt-6 md:grid-cols-3">
              <Metric icon={Eye} label={c.evidence} value={snapshot.evidenceCoverage == null ? "—" : `${Math.round(snapshot.evidenceCoverage)}%`} />
              <Metric icon={ShieldCheck} label={c.safety} value={snapshot.safetyScore == null ? "—" : `${Math.round(snapshot.safetyScore)} / 100`} />
              <Metric icon={Clock3} label={c.updated} value={ageLabel(snapshot.updatedAt, ru, now)} />
            </div>
          </div>
        </div>

        <div className="grid gap-5">
          <SideCard icon={Activity} title={c.whyNow}>
            <div className="space-y-3">
              {reasons.map((reason, index) => (
                <div key={`${reason}-${index}`} className="flex gap-3 text-sm leading-6 text-white/62">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/80" />
                  <span>{reason}</span>
                </div>
              ))}
            </div>
          </SideCard>
          <SideCard icon={Zap} title={c.nextTrigger}>
            <p className="text-sm leading-7 text-white/65">{snapshot.nextTrigger ?? (ru ? "VETO опубликует условие после появления доверенного admission evidence." : "VETO will publish the condition once trusted admission evidence is available.")}</p>
          </SideCard>
          <div className="rounded-[1.6rem] border border-primary/15 bg-primary/[.035] p-6">
            <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.14em] text-primary"><Gauge className="size-4" /> {c.watching}</div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <SmallStat label={ru ? "Рынок" : "Market"} value={snapshot.isLive ? "LIVE" : "—"} />
              <SmallStat label="Evidence" value={snapshot.evidenceCoverage == null ? "—" : `${Math.round(snapshot.evidenceCoverage)}%`} />
              <SmallStat label="Safety" value={snapshot.safetyVerdict ?? "—"} />
              <SmallStat label={ru ? "Модель" : "Model"} value={snapshot.modelVersion ? snapshot.modelVersion.replace("admission-", "v") : "—"} />
            </div>
          </div>
        </div>
      </section>

      <section className="relative border-y border-white/[.06] bg-white/[.012]">
        <div className="mx-auto max-w-[1500px] px-5 py-16 sm:px-8">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.15em] text-white/35"><History className="size-4" /> {c.timeline}</div>
              <h2 className="mt-4 text-3xl font-semibold tracking-[-.045em] sm:text-5xl">{ru ? "Смотри не только ответ. Смотри, как он менялся." : "Don’t just see the answer. See how it changed."}</h2>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-white/45">{c.timelineSub}</p>
            </div>
            <div className="rounded-full border border-white/[.07] bg-black/20 px-3 py-1.5 text-[9px] font-semibold tracking-[.13em] text-white/32">FREE SESSION HISTORY</div>
          </div>

          <div className="mt-9 grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
            <div className="rounded-[1.7rem] border border-white/[.075] bg-[#080a0c] p-5 sm:p-7">
              {timeline.length ? (
                <div className="relative space-y-1 before:absolute before:bottom-3 before:left-[7px] before:top-3 before:w-px before:bg-white/[.07]">
                  {timeline.slice(-4).reverse().map((event, index) => {
                    const eventMeta = stateMeta[event.state];
                    return (
                      <div key={`${event.id}-${event.observedAt}`} className="relative grid grid-cols-[16px_1fr_auto] items-start gap-4 py-4">
                        <span className={`relative z-10 mt-1.5 size-[15px] rounded-full border-4 border-[#080a0c] ${eventMeta.dot}`} />
                        <div>
                          <div className={`text-lg font-semibold tracking-[-.025em] ${eventMeta.tone}`}>{eventMeta.label}</div>
                          <div className="mt-1 text-xs leading-5 text-white/38">{translateReason(event.summaryCode, ru)}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-sm text-white/65">{event.confidence == null ? "—" : `${Math.round(event.confidence)}/100`}</div>
                          <div className="mt-1 text-[10px] text-white/28">{new Date(event.observedAt).toLocaleTimeString(ru ? "ru-RU" : "en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid min-h-[240px] place-items-center text-center"><div><Radio className="mx-auto size-6 text-white/20" /><p className="mt-4 max-w-sm text-sm leading-6 text-white/35">{c.noTimeline}</p></div></div>
              )}
            </div>

            <div className="relative overflow-hidden rounded-[1.7rem] border border-primary/15 bg-[radial-gradient(circle_at_80%_10%,rgba(255,85,61,.12),transparent_22rem),#090a0c] p-6 sm:p-8">
              <div className="absolute right-6 top-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/[.07] px-3 py-1 text-[9px] font-semibold tracking-[.13em] text-primary"><LockKeyhole className="size-3" /> {c.pro}</div>
              <div className="grid size-11 place-items-center rounded-2xl border border-primary/15 bg-primary/[.06] text-primary"><History className="size-5" /></div>
              <h3 className="mt-6 text-2xl font-semibold tracking-[-.035em]">{c.fullTimeline}</h3>
              <p className="mt-3 max-w-lg text-sm leading-7 text-white/45">{c.fullTimelineSub}</p>
              <div className="mt-7 space-y-3 opacity-55 blur-[1.5px]" aria-hidden="true">
                <GhostEvent state="WAIT" width="72%" />
                <GhostEvent state="ENTER WATCH" width="88%" />
                <GhostEvent state="ENTER" width="62%" />
              </div>
              <Link to="/pricing" className="mt-7 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition hover:-translate-y-px">{c.unlockTimeline} <ArrowRight className="size-4" /></Link>
            </div>
          </div>
        </div>
      </section>

      <section className="relative mx-auto max-w-[1500px] px-5 py-16 sm:px-8 lg:py-20">
        <div className="grid gap-4 lg:grid-cols-3">
          <LockedFeature icon={Sparkles} title={c.proEvidence} text={c.proEvidenceSub} c={c} />
          <LockedFeature icon={BellRing} title={c.alerts} text={c.alertsSub} c={c} />
          <LockedFeature icon={Radio} title={c.assets} text={c.assetsSub} c={c} chips={["ETH", "SOL", "GOLD"]} />
        </div>

        <div className="mt-16 grid gap-5 lg:grid-cols-2">
          <AccessCard label={c.free} title={c.freeTitle} items={c.freeItems} free />
          <AccessCard label={c.pro} title={c.proTitle} items={c.proItems} />
        </div>

        <div className="mt-16 overflow-hidden rounded-[2rem] border border-white/[.08] bg-[linear-gradient(135deg,rgba(255,255,255,.035),rgba(255,255,255,.012))] p-7 text-center sm:p-12">
          <div className="mx-auto grid size-12 place-items-center rounded-full border border-white/[.08] bg-white/[.025]"><Eye className="size-5 text-white/60" /></div>
          <h2 className="mx-auto mt-6 max-w-4xl text-[clamp(2.5rem,5vw,5rem)] font-semibold leading-[.96] tracking-[-.06em]">{c.trust}</h2>
          <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-white/42">{ru ? "Публичный BTC LIVE должен заслужить доверие историей собственных решений. Никаких нарисованных сигналов и задним числом переписанных состояний." : "Public BTC LIVE should earn trust through its own decision history. No fabricated signals and no rewriting decisions after the fact."}</p>
          <a href="#top" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black">{c.cta} <ChevronRight className="size-4" /></a>
        </div>

        <p className="mx-auto mt-8 max-w-4xl text-center text-[10px] leading-5 text-white/25">{c.disclaimer}</p>
      </section>
    </main>
  );
}

function Metric({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: string }) {
  return <div className="rounded-xl border border-white/[.055] bg-black/15 p-4"><div className="flex items-center gap-2 text-[9px] font-semibold tracking-[.12em] text-white/28"><Icon className="size-3.5" /> {label}</div><div className="mt-2 font-mono text-sm text-white/65">{value}</div></div>;
}

function SideCard({ icon: Icon, title, children }: { icon: typeof Eye; title: string; children: React.ReactNode }) {
  return <div className="rounded-[1.6rem] border border-white/[.075] bg-white/[.018] p-6"><div className="flex items-center gap-2 text-[10px] font-semibold tracking-[.14em] text-white/34"><Icon className="size-4" /> {title}</div><div className="mt-5">{children}</div></div>;
}

function SmallStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-white/[.055] bg-black/15 p-3"><div className="text-[8px] font-semibold uppercase tracking-[.12em] text-white/25">{label}</div><div className="mt-1.5 truncate font-mono text-xs text-white/60">{value}</div></div>;
}

function GhostEvent({ state, width }: { state: string; width: string }) {
  return <div className="rounded-xl border border-white/[.06] bg-white/[.018] p-4"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-white/45">{state}</span><span className="font-mono text-[10px] text-white/25">••:••:••</span></div><div className="mt-3 h-1 rounded-full bg-white/[.05]"><div className="h-full rounded-full bg-white/20" style={{ width }} /></div></div>;
}

function LockedFeature({ icon: Icon, title, text, c, chips }: { icon: typeof Eye; title: string; text: string; c: Copy; chips?: string[] }) {
  return <article className="group rounded-[1.6rem] border border-white/[.07] bg-white/[.018] p-6 transition hover:-translate-y-1 hover:border-white/[.12]"><div className="flex items-start justify-between"><div className="grid size-10 place-items-center rounded-xl border border-white/[.07] bg-white/[.025] text-white/55"><Icon className="size-4" /></div><span className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-primary/[.045] px-2.5 py-1 text-[8px] font-semibold tracking-[.12em] text-primary"><LockKeyhole className="size-2.5" /> {c.pro}</span></div><h3 className="mt-6 text-xl font-semibold tracking-[-.025em]">{title}</h3><p className="mt-2 text-sm leading-6 text-white/40">{text}</p>{chips ? <div className="mt-5 flex gap-2">{chips.map((chip) => <span key={chip} className="rounded-lg border border-white/[.06] bg-black/20 px-2.5 py-1.5 font-mono text-[10px] text-white/32">{chip}</span>)}</div> : null}<Link to="/pricing" className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-white/55 transition group-hover:text-white">{c.plans} <ChevronRight className="size-3.5" /></Link></article>;
}

function AccessCard({ label, title, items, free = false }: { label: string; title: string; items: string[]; free?: boolean }) {
  return <div className={`rounded-[1.7rem] border p-7 sm:p-8 ${free ? "border-white/[.075] bg-white/[.018]" : "border-primary/18 bg-primary/[.035]"}`}><div className={`text-[10px] font-semibold tracking-[.15em] ${free ? "text-white/35" : "text-primary"}`}>{label}</div><h3 className="mt-4 text-2xl font-semibold tracking-[-.035em]">{title}</h3><div className="mt-6 grid gap-3 sm:grid-cols-2">{items.map((item) => <div key={item} className="flex items-center gap-2 text-sm text-white/55"><span className={`grid size-5 place-items-center rounded-full ${free ? "bg-white/[.045]" : "bg-primary/[.09] text-primary"}`}><Check className="size-3" /></span>{item}</div>)}</div>{free ? <Link to="/live" className="mt-7 inline-flex items-center gap-2 rounded-xl border border-white/[.09] px-4 py-2.5 text-sm font-semibold">BTC LIVE <ArrowRight className="size-4" /></Link> : <Link to="/pricing" className="mt-7 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">PRO <ArrowRight className="size-4" /></Link>}</div>;
}
