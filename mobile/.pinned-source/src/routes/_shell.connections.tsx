import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  DatabaseZap,
  KeyRound,
  Link2,
  LockKeyhole,
  Radio,
  RefreshCw,
  ShieldCheck,
  UserRound,
  Workflow,
} from "lucide-react";
import { MyVetoNav } from "@/components/account/my-veto-nav";
import { Panel, Stat, SurfaceState, Tag } from "@/components/shared/primitives";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { DataEvidenceCatalog } from "@/components/account/data-evidence-catalog";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { useVetoSession } from "@/data/auth/use-veto-session";
import { useVenueComparison } from "@/data/venues/use-venue-comparison";
import { VENUE_CAPABILITIES, type VenueId } from "@/domain/execution-infra";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { LIVE_EXECUTION_ENABLED } from "@/security/credential-boundary";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import { SecureCexConnector } from "@/components/account/secure-cex-connector";

export const Route = createFileRoute("/_shell/connections")({
  head: () => ({
    meta: [
      { title: "Exchange Connections — VETO" },
      {
        name: "description",
        content:
          "Connect read-only portfolio evidence while keeping public multi-venue market intelligence available without an account.",
      },
    ],
  }),
  component: ConnectionsPage,
});

const marketStateLabel = (state: "CHECKING" | "OBSERVED" | "DEGRADED", ru: boolean) =>
  state === "OBSERVED"
    ? (ru ? "Публичные данные подтверждены" : "Public market data verified")
    : state === "CHECKING"
      ? (ru ? "Проверяем источники" : "Checking market sources")
      : (ru ? "Часть источников обновляется" : "Some market sources are refreshing");
const healthLabel = (status: string | undefined, ru: boolean) =>
  status === "HEALTHY"
    ? (ru ? "Стабильно" : "Healthy")
    : status === "DEGRADED"
      ? (ru ? "Медленный ответ" : "Slow response")
      : status === "STALE"
        ? (ru ? "Обновляется" : "Refreshing")
        : (ru ? "Проверяем" : "Checking");
const connectionStateLabel = (connected: boolean, readyNow: boolean, ru: boolean) =>
  connected
    ? (ru ? "Подключено" : "Connected")
    : readyNow
      ? (ru ? "Можно подключить" : "Ready to connect")
      : (ru ? "Нужен защищённый vault" : "Secure vault required");

const usd = (v: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: v < 1000 ? 2 : 0,
  }).format(v || 0);

type SavedConnection = {
  venue: VenueId;
  status: string;
  connection_mode: string;
  account_label: string | null;
  last_verified_at: string | null;
};

const CONNECTION_COPY: Record<VenueId, { mode: string; detail: string }> = {
  hyperliquid: {
    mode: "PUBLIC ADDRESS",
    detail:
      "No API secret required. A public address unlocks positions, fills and portfolio-aware risk.",
  },
  binance: {
    mode: "READ-ONLY API",
    detail:
      "Use USER_DATA permissions only. Trading and withdrawals remain outside the VETO client.",
  },
  bybit: {
    mode: "READ-ONLY API",
    detail: "Use a read-only key. VETO will never request withdrawal permission.",
  },
  okx: {
    mode: "READ-ONLY API",
    detail:
      "Use Read permission only. Trade and Withdraw stay disabled for the first public release.",
  },
};

function ConnectionsPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const auth = useVetoSession();
  const hyperliquid = useHyperliquidAccount();
  const [symbol, setSymbol] = useState("BTC");
  const [saved, setSaved] = useState<SavedConnection[]>([]);
  const [savedState, setSavedState] = useState<"IDLE" | "LOADING" | "READY" | "ERROR">("IDLE");
  const [savedError, setSavedError] = useState<string | null>(null);
  const [connectionRevision, setConnectionRevision] = useState(0);
  const comparison = useVenueComparison(symbol);
  const healthy = comparison.health.filter((h) => h.status === "HEALTHY").length;
  const primary = comparison.routing.primary;
  const backup = comparison.routing.backup;
  const marketDataState = comparison.loading
    ? "CHECKING"
    : healthy >= 2 && comparison.routing.referencePrice > 0
      ? "OBSERVED"
      : "DEGRADED";

  useEffect(() => {
    if (!auth.user || !supabase) {
      setSaved([]);
      setSavedState("IDLE");
      setSavedError(null);
      return;
    }
    let active = true;
    setSavedState("LOADING");
    setSavedError(null);
    void supabase
      .from("veto_connections")
      .select("venue,status,connection_mode,account_label,last_verified_at")
      .eq("user_id", auth.user.id)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setSaved([]);
          setSavedError(error.message);
          setSavedState("ERROR");
          return;
        }
        setSaved((data ?? []) as SavedConnection[]);
        setSavedState("READY");
      });
    return () => {
      active = false;
    };
  }, [auth.user, connectionRevision]);

  const personalConnected = useMemo(() => {
    const fromDb = saved.filter((item) => item.status !== "DISCONNECTED").length;
    const hlObserved = hyperliquid.valid && hyperliquid.snapshot ? 1 : 0;
    const hlSaved = saved.some(
      (item) => item.venue === "hyperliquid" && item.status !== "DISCONNECTED",
    );
    return fromDb + (hlObserved && !hlSaved ? 1 : 0);
  }, [hyperliquid.snapshot, hyperliquid.valid, saved]);

  const venueStatus = (venue: VenueId) => {
    if (venue === "hyperliquid" && hyperliquid.valid && hyperliquid.snapshot) return "CONNECTED";
    return saved.find((item) => item.venue === venue)?.status ?? "NOT CONNECTED";
  };

  return (
    <div className="veto-connections-workspace space-y-4 rise">
      <MyVetoNav />
      <section className="relative overflow-hidden rounded-[1.6rem] border border-white/[.08] bg-[#08090b] p-5 sm:p-7">
        <div className="absolute -right-28 -top-36 size-96 rounded-full border border-primary/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div>
            <div className="veto-kicker">VETO / EXCHANGE CONNECTIONS</div>
            <h1 className="mt-3 max-w-4xl text-3xl font-semibold tracking-[-.045em] sm:text-4xl">
              {ru
                ? "Рынок доступен сразу. Личный риск появляется после read-only подключения."
                : "Market intelligence works immediately. Personal risk starts with read-only evidence."}
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "Публичные цены, funding, spread, latency и cross-venue health не требуют регистрации. Подключение нужно только для баланса, позиций, fills, behavior baseline и portfolio-aware VETO."
                : "Public prices, funding, spread, latency and cross-venue health need no registration. Connect only when you want balance, positions, fills, behavior baseline and portfolio-aware VETO."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Tag
              tone={
                marketDataState === "OBSERVED"
                  ? "pos"
                  : marketDataState === "CHECKING"
                    ? "info"
                    : "warn"
              }
            >
              {marketStateLabel(marketDataState, ru)}
            </Tag>
            <Tag tone={LIVE_EXECUTION_ENABLED ? "neg" : "info"}>
              {LIVE_EXECUTION_ENABLED
                ? (ru ? "Реальное исполнение включено" : "Live execution enabled")
                : (ru ? "Сначала read-only" : "Read-only first")}
            </Tag>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-4">
          <Stat label="Public venues" value={VENUE_CAPABILITIES.length} />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Healthy market feeds"
            value={`${healthy} / 4`}
            tone={healthy >= 3 ? "text-pos" : healthy >= 2 ? "text-warn" : "text-neg"}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Personal connections"
            value={savedState === "ERROR" ? "—" : personalConnected}
            sub={
              !auth.authenticated
                ? (ru ? "Войдите для синхронизации" : "Sign in to sync")
                : savedState === "LOADING"
                  ? (ru ? "Проверяем подключения" : "Checking connections")
                  : savedState === "ERROR"
                    ? (ru ? "Не удалось подтвердить" : "Could not verify")
                    : "My VETO workspace"
            }
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat label="Primary public route" value={primary?.toUpperCase() || "—"} />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat label={ru ? "Реальное исполнение" : "Live execution"} value={ru ? "ЗАКРЫТО" : "LOCKED"} sub={ru ? "Paper / сначала проверка" : "Paper / review-first"} tone="text-warn" />
        </Panel>
      </section>

      <DataEvidenceCatalog ru={ru} />

      <Panel
        title={ru ? "Ваши подключения" : "Your read-only connections"}
        subtitle={
          ru
            ? "Персональные evidence-источники. Market data ниже работает и без них."
            : "Personal evidence sources. Public market data below works without them."
        }
        action={
          auth.authenticated ? <Tag tone="pos">MY VETO</Tag> : <Tag tone="neutral">GUEST</Tag>
        }
      >
        {savedState === "ERROR" ? (
          <div className="mb-4 space-y-3">
            <SurfaceState
              state="degraded"
              compact
              title={ru ? "Не удалось подтвердить сохранённые подключения" : "Saved connections could not be verified"}
              detail={ru
                ? "VETO не будет считать ошибку чтения как ноль подключений. Публичные market data продолжают работать, а персональный connection state останется неопределённым до восстановления."
                : "VETO will not treat a read failure as zero connections. Public market data keeps working while personal connection state remains unknown until recovery."}
            />
            {savedError ? (
              <details className="workspace-disclosure">
                <summary>{ru ? "Техническая диагностика" : "Technical diagnostics"}</summary>
                <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words rounded-xl border border-white/[.07] bg-black/30 p-3 text-[10px] leading-5 text-muted-foreground">
                  {savedError}
                </pre>
              </details>
            ) : null}
          </div>
        ) : null}
        {!auth.authenticated ? (
          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-info/20 bg-info/[.035] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-3">
              <UserRound className="mt-0.5 size-4 shrink-0 text-info" />
              <div>
                <div className="text-sm font-semibold">
                  {ru
                    ? "Регистрация нужна только для личного workspace"
                    : "Registration is only for your private workspace"}
                </div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {ru
                    ? "Создайте аккаунт, чтобы подключения, risk policy и стратегия синхронизировались между устройствами."
                    : "Create an account to sync connections, risk policy and strategy across devices."}
                </p>
              </div>
            </div>
            <Link
              to="/auth"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-info/10 px-3 py-2 text-xs font-semibold text-info"
            >
              {ru ? "Войти / создать" : "Sign in / create"}
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        ) : null}

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {VENUE_CAPABILITIES.map((venue) => {
            const status = venueStatus(venue.id);
            const connected =
              status === "CONNECTED" || status === "HEALTHY" || status === "VERIFIED";
            const readyNow = venue.id === "hyperliquid" || (auth.authenticated && (venue.id === "binance" || venue.id === "bybit"));
            return (
              <article
                key={venue.id}
                className={`rounded-2xl border p-4 ${connected ? "border-pos/25 bg-pos/[.035]" : "border-white/[.07] bg-black/15"}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">{venue.label}</div>
                    <div className="mt-1 text-[9px] font-semibold uppercase tracking-[.12em] text-muted-foreground">
                      {CONNECTION_COPY[venue.id].mode}
                    </div>
                  </div>
                  <Tag tone={connected ? "pos" : readyNow ? "info" : "neutral"}>
                    {connectionStateLabel(connected, readyNow, ru)}
                  </Tag>
                </div>
                <p className="mt-3 min-h-16 text-[11px] leading-5 text-muted-foreground">
                  {CONNECTION_COPY[venue.id].detail}
                </p>
                <div className="mt-4 space-y-2 text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Market data</span>
                    <span className="text-pos">{ru ? "Публично" : "Public"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Account read</span>
                    <span>
                      {connected
                        ? (ru ? "Подключено" : "Connected")
                        : readyNow
                          ? (ru ? "Можно подключить" : "Ready to connect")
                          : (ru ? "После защищённого vault" : "After secure vault")}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Trading</span>
                    <span className="text-warn">{ru ? "Закрыто" : "Locked"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Withdrawals</span>
                    <span className="text-pos">{ru ? "Никогда" : "Never"}</span>
                  </div>
                </div>
                {venue.id === "hyperliquid" ? (
                  <Link
                    to="/account"
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/[.06] px-3 py-2.5 text-xs font-semibold text-primary"
                  >
                    {connected ? "View portfolio evidence" : "Connect public address"}
                    <ArrowRight className="size-3.5" />
                  </Link>
                ) : venue.id === "binance" || venue.id === "bybit" ? (
                  <SecureCexConnector
                    venue={venue.id}
                    authenticated={auth.authenticated}
                    connected={connected}
                    ru={ru}
                    onUpdated={() => setConnectionRevision((value) => value + 1)}
                  />
                ) : (
                  <div className="mt-4 rounded-xl border border-white/[.07] bg-white/[.02] px-3 py-2.5 text-center text-[10px] leading-4 text-muted-foreground">
                    {ru
                      ? "OKX остаётся закрыт: VETO не может серверно подтвердить, что обычный ключ не имеет Trade или Withdraw прав. Не вводите ключ в браузере."
                      : "OKX remains closed: VETO cannot server-verify that a standard key lacks Trade or Withdraw permission. Do not enter a key in the browser."}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </Panel>

      <Panel
        title={ru ? "Публичная venue comparison" : "Public venue comparison"}
        subtitle={
          ru
            ? "Сравнение 10 production-активов через Hyperliquid, Binance, Bybit и OKX — без подключения аккаунта"
            : "Compare the 10 production assets across Hyperliquid, Binance, Bybit and OKX — no account connection required"
        }
        action={
          <div className="flex max-w-[72vw] gap-1 overflow-x-auto pb-1 sm:max-w-[560px]">
            {PRODUCTION_DECISION_SYMBOLS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSymbol(s)}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-semibold ${symbol === s ? "bg-primary text-primary-foreground" : "bg-surface-2 text-muted-foreground"}`}
              >
                <AssetIdentity symbol={s} size={20} compact />
              </button>
            ))}
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-xs">
            <thead>
              <tr className="border-b border-hairline text-left text-[9px] uppercase tracking-[.13em] text-muted-foreground">
                <th className="py-2">Venue</th>
                <th>Health</th>
                <th>Last</th>
                <th>Bid / Ask</th>
                <th>Spread</th>
                <th>24h</th>
                <th>Funding</th>
                <th>Latency</th>
                <th>Route score</th>
              </tr>
            </thead>
            <tbody>
              {VENUE_CAPABILITIES.map((venue) => {
                const quote = comparison.quotes.find((item) => item.venue === venue.id);
                const health = comparison.health.find((item) => item.venue === venue.id);
                const rank = comparison.routing.ranked.find((item) => item.venue === venue.id);
                return (
                  <tr key={venue.id} className="border-b border-hairline/70">
                    <td className="py-3 font-semibold">{venue.label}</td>
                    <td>
                      <Tag
                        tone={
                          health?.status === "HEALTHY"
                            ? "pos"
                            : health?.status === "DEGRADED"
                              ? "warn"
                              : "neg"
                        }
                      >
                        {healthLabel(health?.status, ru)}
                      </Tag>
                    </td>
                    <td className="num">{quote ? usd(quote.last) : "—"}</td>
                    <td className="num text-muted-foreground">
                      {quote ? `${usd(quote.bid)} / ${usd(quote.ask)}` : "—"}
                    </td>
                    <td className="num">{quote ? `${quote.spreadBps.toFixed(2)} bps` : "—"}</td>
                    <td
                      className={`num ${quote && quote.change24hPct >= 0 ? "text-pos" : "text-neg"}`}
                    >
                      {quote
                        ? `${quote.change24hPct >= 0 ? "+" : ""}${quote.change24hPct.toFixed(2)}%`
                        : "—"}
                    </td>
                    <td className="num">
                      {quote?.fundingRate != null
                        ? `${(quote.fundingRate * 100).toFixed(4)}%`
                        : "—"}
                    </td>
                    <td className="num">{quote ? `${quote.latencyMs}ms` : "—"}</td>
                    <td>
                      <Tag
                        tone={
                          (rank?.score ?? 0) >= 75
                            ? "pos"
                            : (rank?.score ?? 0) >= 50
                              ? "warn"
                              : "neg"
                        }
                      >
                        {rank?.score ?? "—"}
                      </Tag>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-4 grid gap-3 lg:grid-cols-[1.15fr_.85fr]">
          <div className="rounded-xl border border-hairline bg-[#09090b] p-4">
            <div className="label-xs">Data routing</div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">{primary?.toUpperCase() || "—"}</span>
              <span className="text-muted-foreground">primary</span>
              {backup ? (
                <>
                  <span className="text-muted-foreground">·</span>
                  <span className="font-semibold">{backup.toUpperCase()}</span>
                  <span className="text-muted-foreground">backup</span>
                </>
              ) : null}
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {comparison.routing.degraded
                ? (ru
                    ? "Часть независимых источников сейчас обновляется. VETO снижает уверенность, а не подменяет недостающие данные."
                    : "Some independent sources are refreshing. VETO lowers confidence instead of fabricating missing data.")
                : (ru
                    ? "Основной и резервный источники доступны, а котировки проходят базовую проверку согласованности."
                    : "Primary and backup sources are available and quotes pass the base consistency check.")}
            </p>
          </div>
          <div className="rounded-xl border border-hairline bg-[#09090b] p-4">
            <div className="label-xs">Reference price</div>
            <div className="num mt-2 text-2xl font-semibold">
              {comparison.routing.referencePrice ? usd(comparison.routing.referencePrice) : "—"}
            </div>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
              Median of available venue quotes reduces sensitivity to a single bad source.
            </p>
          </div>
        </div>
      </Panel>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Security boundary" subtitle="What VETO deliberately refuses to do">
          <div className="space-y-3">
            {(
              [
                [
                  LockKeyhole,
                  "Raw exchange secrets never belong in localStorage, analytics or browser logs",
                ],
                [
                  KeyRound,
                  "Binance / Bybit / OKX need a server-side per-user vault before account-read can ship",
                ],
                [ShieldCheck, "Withdrawal scopes are architecturally forbidden"],
                [DatabaseZap, "Personal evidence is separated from public market-data routing"],
              ] as const
            ).map(([Icon, text]) => (
              <div
                key={text}
                className="flex gap-3 rounded-xl border border-hairline bg-[#09090b] p-3"
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="text-xs leading-5">{text}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel
          title="Release connection ladder"
          subtitle="What users can safely do in the first public release"
        >
          <div className="space-y-3">
            <Step
              icon={<Radio className="size-4" />}
              title="Public market intelligence"
              detail="Available immediately across four venues."
              tone="pos"
            />
            <Step
              icon={<Link2 className="size-4" />}
              title="Hyperliquid portfolio evidence"
              detail="Available now through a public address."
              tone="pos"
            />
            <Step
              icon={<KeyRound className="size-4" />}
              title="CEX account read"
              detail="Enable only after secure per-user server vault and verification are wired."
              tone="warn"
            />
            <Step
              icon={<Workflow className="size-4" />}
              title="Live execution"
              detail="Remains locked; paper decision and reconciliation come first."
              tone="neutral"
            />
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Step({
  icon,
  title,
  detail,
  tone,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
  tone: "pos" | "warn" | "neutral";
}) {
  return (
    <div className="flex gap-3 rounded-xl border border-hairline bg-[#09090b] p-3">
      <span
        className={
          tone === "pos" ? "text-pos" : tone === "warn" ? "text-warn" : "text-muted-foreground"
        }
      >
        {tone === "pos" ? <CheckCircle2 className="size-4" /> : icon}
      </span>
      <div>
        <div className="text-xs font-semibold">{title}</div>
        <p className="mt-1 text-[10px] leading-5 text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}
