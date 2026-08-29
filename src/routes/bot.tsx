import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Bot,
  BrainCircuit,
  Cpu,
  Languages,
  LockKeyhole,
  Power,
  Route as RouteIcon,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Wordmark } from "@/components/shared/logo";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/bot")({
  head: () => ({
    meta: [
      { title: "VETO Agent — Autonomous decision & execution intelligence" },
      {
        name: "description",
        content:
          "A fail-closed autonomous decision and paper-execution agent that checks evidence, portfolio risk, market regime, liquidity and execution cost before any trade authority is granted.",
      },
    ],
  }),
  component: BotLanding,
});

function BotLanding() {
  const { locale, setLocale } = useI18n();
  const ru = locale === "ru";

  const modes = [
    {
      icon: BrainCircuit,
      title: "Signal Only",
      state: "OBSERVE",
      text: ru
        ? "Система формирует directional intelligence, но не получает право исполнять сделку."
        : "The system forms directional intelligence but receives no execution authority.",
    },
    {
      icon: Cpu,
      title: "Algorithmic Paper",
      state: "PAPER",
      text: ru
        ? "Детерминированный paper-бот получает размер, стоп, цель и маршрут только после прохождения всех gates."
        : "A deterministic paper bot receives size, stop, target and route only after every gate passes.",
    },
    {
      icon: RouteIcon,
      title: "Execution Agent",
      state: "ADAPTIVE",
      text: ru
        ? "Адаптивно разбивает разрешённый notional на child-slices и переоценивает условия после каждого шага."
        : "Adaptively splits approved notional into child slices and re-evaluates conditions after every step.",
    },
    {
      icon: LockKeyhole,
      title: "Guarded Live",
      state: "LOCKED",
      text: ru
        ? "Live transport физически заблокирован, пока не доказаны reconciliation, server policy и безопасная торговая инфраструктура."
        : "Live transport remains physically locked until reconciliation, server policy and safe trading infrastructure are proven.",
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-white/[.055] bg-[#050607]/80 backdrop-blur-2xl">
        <div className="mx-auto flex h-[72px] max-w-[1600px] items-center justify-between px-5 sm:px-8">
          <Link to="/" aria-label="VETO home"><Wordmark size="md" /></Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale(locale === "en" ? "ru" : "en")}
              className="flex h-10 items-center gap-2 rounded-xl border border-white/[.075] bg-white/[.02] px-3 text-[9px] font-semibold tracking-[.14em] text-muted-foreground transition hover:border-white/[.14] hover:text-foreground"
            >
              <Languages className="size-3.5" />
              {locale.toUpperCase()}
            </button>
            <Link
              to="/auth"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:-translate-y-px"
            >
              {ru ? "Открыть VETO" : "Open VETO"}
              <UserRound className="size-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-5 pb-24 sm:px-8">
        <section className="grid min-h-[calc(100vh-72px)] items-center gap-10 py-12 xl:grid-cols-[.88fr_1.12fr] xl:gap-16">
          <div className="rise">
            <div className="flex flex-wrap items-center gap-3">
              <div className="veto-kicker">VETO / AUTONOMOUS DECISION AGENT</div>
              <span className="rounded-full border border-pos/20 bg-pos/[.045] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[.13em] text-pos">
                fail closed by default
              </span>
            </div>

            <h1 className="mt-7 max-w-5xl text-[clamp(3.2rem,7.2vw,7.8rem)] font-semibold leading-[.88] tracking-[-.065em]">
              {ru ? "Бот, который умеет не торговать." : "The bot that knows when not to trade."}
            </h1>

            <p className="mt-7 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
              {ru
                ? "VETO Agent не начинает с BUY или SELL. Сначала он проверяет качество данных, market safety, regime, FIO evidence, portfolio risk, capital allocation, liquidity, execution cost и stress. Если доказательств недостаточно — результат WAIT, а не выдуманная сделка."
                : "VETO Agent does not start with BUY or SELL. It first checks data quality, market safety, regime, FIO evidence, portfolio risk, capital allocation, liquidity, execution cost and stress. If evidence is insufficient, the result is WAIT — not an invented trade."}
            </p>

            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                to="/auth"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:-translate-y-px"
              >
                {ru ? "Запустить Paper Agent" : "Launch Paper Agent"}
                <ArrowRight className="size-4" />
              </Link>
              <Link
                to="/markets"
                className="inline-flex items-center gap-2 rounded-xl border border-white/[.09] bg-white/[.025] px-5 py-3 text-sm font-medium transition hover:border-white/[.15] hover:bg-white/[.045]"
              >
                {ru ? "Посмотреть Market Safety" : "View Market Safety"}
                <ShieldCheck className="size-4" />
              </Link>
            </div>

            <div className="mt-9 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
              <Metric label="DEFAULT" value="WAIT" />
              <Metric label="AUTHORITY" value="EARNED" />
              <Metric label="PAPER" value="ACTIVE" />
              <Metric label="LIVE" value="LOCKED" danger />
            </div>
          </div>

          <AgentConsole ru={ru} />
        </section>

        <section className="border-y border-white/[.06] py-14">
          <div className="grid gap-6 lg:grid-cols-[.72fr_1.28fr] lg:items-end">
            <div>
              <div className="veto-kicker">AUTHORITY LADDER</div>
              <h2 className="mt-4 text-3xl font-semibold tracking-[-.045em] sm:text-5xl">
                {ru ? "Автоматизация получает только ту власть, которую система может доказать." : "Automation gets only the authority the system can prove."}
              </h2>
            </div>
            <p className="max-w-2xl text-sm leading-7 text-muted-foreground lg:justify-self-end">
              {ru
                ? "Каждый следующий режим требует больше наблюдаемого evidence. Kill Switch, Safety, Admission, Portfolio и Route остаются независимыми hard gates."
                : "Every higher mode requires more observed evidence. Kill Switch, Safety, Admission, Portfolio and Route remain independent hard gates."}
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {modes.map(({ icon: Icon, title, state, text }, index) => (
              <article key={title} className="rounded-2xl border border-white/[.07] bg-white/[.018] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="grid size-10 place-items-center rounded-xl border border-white/[.08] bg-black/20">
                    <Icon className="size-4" />
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-[9px] font-bold tracking-[.13em] ${state === "LOCKED" ? "border-neg/25 bg-neg/[.05] text-neg" : "border-white/[.09] bg-white/[.025] text-muted-foreground"}`}>
                    {state}
                  </span>
                </div>
                <div className="mt-5 text-[9px] font-semibold tracking-[.18em] text-muted-foreground">0{index + 1}</div>
                <h3 className="mt-2 text-lg font-semibold tracking-[-.025em]">{title}</h3>
                <p className="mt-3 text-xs leading-6 text-muted-foreground">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="grid gap-5 py-16 lg:grid-cols-3">
          <ProofCard
            icon={ShieldCheck}
            eyebrow="EVIDENCE"
            title={ru ? "Нет доказательства — нет сделки" : "No evidence, no trade"}
            text={ru ? "Stale или отсутствующие inputs становятся DATA_GAP. Система не подставляет удобные значения вместо фактов." : "Stale or missing inputs become DATA_GAP. The system does not substitute convenient values for facts."}
          />
          <ProofCard
            icon={Power}
            eyebrow="CONTROL"
            title="Global Kill Switch"
            text={ru ? "Операторский interlock и серверные policy gates отделены друг от друга. Один UI-переключатель не может обойти backend safety." : "Operator interlock and server policy gates are separate. One UI toggle cannot bypass backend safety."}
          />
          <ProofCard
            icon={Bot}
            eyebrow="EXECUTION"
            title={ru ? "Сначала paper. Потом доказательства." : "Paper first. Evidence before live."}
            text={ru ? "Execution Agent планирует и переоценивает paper execution. Live-order transport не рекламируется как готовый, пока физически не включён и не доказан." : "Execution Agent plans and re-evaluates paper execution. Live order transport is not marketed as ready until it is physically enabled and proven."}
          />
        </section>

        <section className="rounded-[1.7rem] border border-white/[.075] bg-white/[.02] p-6 sm:p-9">
          <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <div className="veto-kicker">VETO AGENT</div>
              <h2 className="mt-4 max-w-4xl text-3xl font-semibold tracking-[-.045em] sm:text-5xl">
                {ru ? "Не автоматизируй импульс. Автоматизируй дисциплину." : "Don’t automate impulse. Automate discipline."}
              </h2>
              <p className="mt-4 max-w-3xl text-sm leading-7 text-muted-foreground">
                {ru ? "Подключи workspace, наблюдаемый portfolio state и evidence stack. VETO сам покажет, какой уровень authority заслужен прямо сейчас." : "Connect a workspace, observed portfolio state and the evidence stack. VETO will show which level of authority is actually earned right now."}
              </p>
            </div>
            <Link
              to="/auth"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:-translate-y-px"
            >
              {ru ? "Создать My VETO" : "Create My VETO"}
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

function Metric({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="rounded-xl border border-white/[.07] bg-white/[.018] p-3">
      <div className="text-[8px] font-semibold tracking-[.16em] text-muted-foreground">{label}</div>
      <div className={`mt-2 text-sm font-semibold ${danger ? "text-neg" : "text-foreground"}`}>{value}</div>
    </div>
  );
}

function AgentConsole({ ru }: { ru: boolean }) {
  const gates = [
    ["MARKET SAFETY", "PASS"],
    ["TRADE ADMISSION", "PASS"],
    ["REGIME + FIO", "PASS"],
    ["PORTFOLIO", "WAIT"],
    ["CAPITAL ALLOCATION", "WAIT"],
    ["EXECUTION ROUTE", "WAIT"],
  ];
  return (
    <div className="relative overflow-hidden rounded-[1.6rem] border border-white/[.085] bg-[#08090b] p-5 shadow-[0_30px_100px_rgba(0,0,0,.35)] sm:p-6">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_70%_0%,rgba(255,85,61,.09),transparent_38%)]" />
      <div className="relative">
        <div className="flex items-center justify-between gap-3 border-b border-white/[.07] pb-4">
          <div>
            <div className="text-[9px] font-semibold tracking-[.18em] text-muted-foreground">AUTONOMY CYCLE / BTC</div>
            <div className="mt-2 text-xl font-semibold tracking-[-.03em]">EXECUTION AGENT</div>
          </div>
          <span className="rounded-full border border-warn/25 bg-warn/[.045] px-3 py-1.5 text-[9px] font-bold tracking-[.14em] text-warn">WAIT / DATA_GAP</span>
        </div>

        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {gates.map(([name, state]) => (
            <div key={name} className="flex items-center justify-between rounded-xl border border-white/[.06] bg-white/[.015] px-3 py-3">
              <span className="text-[9px] font-semibold tracking-[.12em] text-muted-foreground">{name}</span>
              <span className={`text-[9px] font-bold tracking-[.12em] ${state === "PASS" ? "text-pos" : "text-warn"}`}>{state}</span>
            </div>
          ))}
        </div>

        <div className="mt-5 rounded-xl border border-warn/20 bg-warn/[.025] p-4">
          <div className="text-[9px] font-semibold tracking-[.16em] text-warn">WHY NO TRADE?</div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            {ru
              ? "Недостаточно подтверждённого portfolio / correlation evidence для выдачи execution authority. VETO ждёт данные вместо того, чтобы угадывать."
              : "Insufficient observed portfolio / correlation evidence to grant execution authority. VETO waits for data instead of guessing."}
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-white/[.07] pt-4 text-[9px] font-semibold tracking-[.14em] text-muted-foreground">
          <span>ORDER TRANSPORT</span>
          <span className="text-neg">PHYSICALLY LOCKED</span>
        </div>
      </div>
    </div>
  );
}

function ProofCard({ icon: Icon, eyebrow, title, text }: { icon: typeof ShieldCheck; eyebrow: string; title: string; text: string }) {
  return (
    <article className="rounded-2xl border border-white/[.07] bg-white/[.018] p-5">
      <div className="flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-xl border border-primary/15 bg-primary/[.045] text-primary"><Icon className="size-4" /></div>
        <div className="text-[9px] font-semibold tracking-[.16em] text-muted-foreground">{eyebrow}</div>
      </div>
      <h3 className="mt-5 text-xl font-semibold tracking-[-.03em]">{title}</h3>
      <p className="mt-3 text-xs leading-6 text-muted-foreground">{text}</p>
    </article>
  );
}
