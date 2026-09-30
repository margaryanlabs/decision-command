import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Database,
  Gauge,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import { MyVetoNav } from "@/components/account/my-veto-nav";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { useDerivativesPolicyStatus } from "@/data/execution/use-derivatives-policy-status";
import { loadRiskRules } from "@/domain/risk-rules";
import { useI18n } from "@/lib/i18n";
import { LIVE_EXECUTION_ENABLED } from "@/security/credential-boundary";

export const Route = createFileRoute("/_shell/settings")({
  head: () => ({
    meta: [
      { title: "Settings & Security — VETO" },
      {
        name: "description",
        content: "VETO workspace, derivatives, risk policy, account boundaries and security settings.",
      },
      { property: "og:title", content: "Settings & Security — VETO" },
    ],
  }),
  component: SettingsPage,
});

function venueStateLabel(live: boolean, configured: boolean, ru: boolean) {
  if (live) return ru ? "Подключено" : "Connected";
  if (configured) return ru ? "Требует проверки" : "Needs attention";
  return ru ? "Не подключено" : "Not connected";
}
function derivativesStateLabel(status: string, ru: boolean) {
  return status === "LIVE"
    ? (ru ? "Политика подтверждена" : "Policy verified")
    : (ru ? "Политика обновляется" : "Policy refreshing");
}
function ruleModeLabel(mode: string, ru: boolean) {
  if (mode === "BLOCK") return ru ? "Блокирует" : "Blocks";
  if (mode === "CONFIRM") return ru ? "Нужно подтверждение" : "Needs confirmation";
  return ru ? "Предупреждает" : "Warns";
}

function SettingsPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const state = useConsolidatedAccounts();
  const derivatives = useDerivativesPolicyStatus();
  const rules = loadRiskRules();
  const activeRules = rules.filter((rule) => rule.enabled);
  const blockingRules = activeRules.filter((rule) => rule.mode === "BLOCK");
  const venueRows = ["hyperliquid", "binance", "bybit", "okx"].map((venue) => {
    const account = state.accounts.find((row) => row.venue === venue);
    const server = state.serverAccounts.find((row) => row.venue === venue);
    return {
      venue,
      live: Boolean(account),
      configured: venue === "hyperliquid" ? state.hyper.valid : Boolean(server?.configured),
      error: venue === "hyperliquid" ? state.hyper.error : server?.error,
    };
  });
  const dp = derivatives.data;

  return (
    <div className="veto-settings-workspace space-y-4">
      <MyVetoNav />
      <section className="veto-settings-hero relative overflow-hidden rounded-[1.7rem] border border-hairline p-5 md:p-7">
        <div className="relative grid gap-7 xl:grid-cols-[1fr_360px] xl:items-end">
          <div>
            <div className="veto-eyebrow">VETO / SETTINGS & SECURITY</div>
            <h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">
              {ru
                ? "Настройки капитала должны быть видимыми, ограниченными и проверяемыми."
                : "Capital settings should be visible, bounded and auditable."}
            </h1>
            <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "Здесь видно, что реально подключено, какой futures/leverage policy активен и какие границы нельзя обойти через интерфейс."
                : "See what is connected, which futures/leverage policy is active, and which boundaries the UI cannot bypass."}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Tag tone="pos">{ru ? "Сначала read-only" : "Read-only first"}</Tag>
              <Tag tone={LIVE_EXECUTION_ENABLED ? "warn" : "pos"}>
                {LIVE_EXECUTION_ENABLED
                  ? (ru ? "Реальное исполнение включено" : "Live execution enabled")
                  : (ru ? "Реальное исполнение закрыто" : "Live execution locked")}
              </Tag>
              <Tag tone={derivatives.status === "LIVE" ? "pos" : "warn"}>
                {derivativesStateLabel(derivatives.status, ru)}
              </Tag>
            </div>
          </div>
          <div className="veto-security-boundary rounded-2xl border border-white/[.08] p-5">
            <div className="flex items-center justify-between">
              <span className="veto-eyebrow">SECURITY BOUNDARY</span>
              <ShieldCheck className="size-4 text-pos" />
            </div>
            <div className="mt-6 text-3xl font-semibold tracking-[-.04em]">Server policy wins.</div>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              {ru
                ? "Браузер может показать и запросить параметры paper-сделки, но не может сам поднять server max leverage, включить cross margin или разблокировать live transport."
                : "The browser can display and request paper-trade parameters, but cannot raise server max leverage, enable cross margin or unlock live transport."}
            </p>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-white/[.08] bg-white/[.018] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/[.08] bg-black/30 text-primary">
            <UserRound className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold">{ru ? "Аккаунт и персональный workspace" : "Account & personal workspace"}</div>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
              {ru
                ? "Профиль, стратегия, Decision Memory и подключённые аккаунты собраны в My VETO. Здесь остаются только действующие controls и security boundaries."
                : "Profile, strategy, Decision Memory and connected accounts live in My VETO. This page keeps only active controls and security boundaries."}
            </p>
          </div>
        </div>
        <Link to="/profile" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-white/[.10] px-4 py-2.5 text-xs font-semibold transition hover:bg-white/[.04]">
          {ru ? "Открыть My VETO" : "Open My VETO"}
          <ArrowUpRight className="size-3.5" />
        </Link>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel bodyClassName="p-4"><Stat label={ru ? "Подключённые аккаунты" : "Connected accounts"} value={`${state.liveVenues}/4`} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Настроено" : "Configured"} value={`${state.configuredVenues}/4`} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Активные правила" : "Active rules"} value={activeRules.length} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru ? "Жёсткие лимиты" : "Hard limits"} value={blockingRules.length} tone={blockingRules.length ? "text-neg" : "text-pos"} /></Panel>
      </section>

      <section className="grid gap-3 lg:grid-cols-[1.1fr_.9fr]">
        <Panel title="Data connections" subtitle={ru ? "Что VETO реально видит сейчас" : "What VETO can actually observe right now"}>
          <div className="grid gap-2 sm:grid-cols-2">
            {venueRows.map((row) => (
              <div key={row.venue} className="rounded-xl border border-hairline bg-[#09090b] p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2"><Database className="size-4 text-primary" /><span className="text-sm font-semibold capitalize">{row.venue}</span></div>
                  <Tag tone={row.live ? "pos" : row.configured ? "warn" : "neutral"}>{venueStateLabel(row.live, row.configured, ru)}</Tag>
                </div>
                {row.error && <p className="mt-2 text-[10px] leading-4 text-muted-foreground">{row.error}</p>}
              </div>
            ))}
          </div>
          <Link to="/connections" className="mt-4 inline-flex items-center gap-1 text-xs text-primary hover:underline">Connector Control Plane <ArrowUpRight className="size-3" /></Link>
        </Panel>

        <Panel title="Risk policy" subtitle={ru ? "Персональные ограничения применяются до paper approval" : "Personal constraints are evaluated before paper approval"}>
          <div className="space-y-2">
            {activeRules.map((rule) => (
              <div key={rule.key} className="flex items-center justify-between rounded-lg border border-hairline px-3 py-2 text-xs">
                <span>{rule.key}</span>
                <div className="flex items-center gap-2"><span className="num text-muted-foreground">{rule.value}</span><Tag tone={rule.mode === "BLOCK" ? "neg" : rule.mode === "CONFIRM" ? "warn" : "info"}>{ruleModeLabel(rule.mode, ru)}</Tag></div>
              </div>
            ))}
          </div>
          <Link to="/automations" className="mt-4 inline-flex items-center gap-1 rounded-xl border border-hairline px-3 py-2 text-xs hover:bg-surface-2"><SlidersHorizontal className="size-3" />{ru ? "Изменить Risk Policy" : "Edit Risk Policy"}</Link>
        </Panel>
      </section>

      <details className="workspace-disclosure">
        <summary>
          <span>{ru ? "Расширенная security и execution диагностика" : "Advanced security & execution diagnostics"}</span>
          <small>{ru ? "Server policy, credentials и production gates" : "Server policy, credentials and production gates"}</small>
        </summary>
        <div className="space-y-4 pt-4">
        <Panel
          title={ru ? "Futures & Leverage Policy" : "Futures & Leverage Policy"}
          subtitle={
            dp
              ? `${dp.policy_version} · server authoritative · ${new Date(dp.updated_at).toLocaleString()}`
              : derivatives.error ?? (ru ? "Ожидание server read model" : "Waiting for server read model")
          }
          action={<Gauge className="size-4 text-primary" />}
        >
          {dp ? (
            <>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-hairline bg-[#09090b] p-4">
                  <div className="label-xs">INSTRUMENT</div>
                  <div className="mt-2 flex items-center gap-2"><Tag tone="info">{dp.instrument_mode}</Tag><span className="text-sm font-semibold">{dp.position_mode}</span></div>
                  <div className="mt-2 text-[10px] text-muted-foreground">Spot forces 1×. Perpetual routes only derivative venues.</div>
                </div>
                <div className="rounded-xl border border-hairline bg-[#09090b] p-4">
                  <div className="label-xs">MARGIN</div>
                  <div className="mt-2 flex items-center gap-2"><Tag tone={dp.margin_mode === "CROSS" ? "warn" : "pos"}>{dp.margin_mode}</Tag><span className="text-sm font-semibold">max {dp.maximum_margin_utilization_pct}%</span></div>
                  <div className="mt-2 text-[10px] text-muted-foreground">Cross requires a separate server-side opt-in.</div>
                </div>
                <div className="rounded-xl border border-hairline bg-[#09090b] p-4">
                  <div className="label-xs">LEVERAGE</div>
                  <div className="num mt-2 text-2xl font-semibold">{dp.target_leverage}× <span className="text-sm text-muted-foreground">/ max {dp.maximum_leverage}×</span></div>
                  <div className="mt-2 text-[10px] text-muted-foreground">Application hard ceiling: 20×.</div>
                </div>
                <div className="rounded-xl border border-hairline bg-[#09090b] p-4">
                  <div className="label-xs">DERIVATIVES GUARDS</div>
                  <div className="mt-2 text-sm font-semibold">liq ≥ {dp.minimum_liquidation_buffer_pct}%</div>
                  <div className="mt-1 text-xs text-muted-foreground">|funding| ≤ {dp.maximum_abs_funding_rate_bps} bps</div>
                  <div className="mt-1 text-[10px] text-pos">reduce-only exits required</div>
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-info/20 bg-info/[.035] p-4 text-xs leading-5 text-muted-foreground">
                {ru
                  ? "Эти значения управляют autonomous PAPER/SHADOW контуром. Конкретная paper-сделка может попросить меньшее плечо; больше server maximum — блокируется. Изменение production policy делается через защищённый server configuration, а не publishable browser key."
                  : "These values govern autonomous PAPER/SHADOW. A paper trade may request less leverage; anything above the server maximum is blocked. Production policy changes happen through protected server configuration, never a publishable browser key."}
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-warn/20 bg-warn/[.03] p-4 text-sm text-warn">
              {ru
                ? "Derivatives policy read model недоступен. До его восстановления VETO не должен считать повышенное плечо разрешённым."
                : "The derivatives policy read model is unavailable. VETO must not treat elevated leverage as authorized until it is restored."}
            </div>
          )}
        </Panel>
        <section className="grid gap-3 lg:grid-cols-3">
          <Panel title={ru ? "Секреты" : "Credentials"}>
            <div className="grid size-10 place-items-center rounded-xl border border-pos/20 bg-pos/[.04] text-pos"><KeyRound className="size-4" /></div>
            <div className="mt-3 text-sm font-semibold">{ru ? "Только server-side" : "Server-side only"}</div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">Binance, Bybit и OKX credentials остаются на сервере. React не получает raw API secrets.</p>
          </Panel>
          <Panel title={ru ? "Запрещённые права" : "Forbidden permissions"}>
            <div className="grid size-10 place-items-center rounded-xl border border-neg/20 bg-neg/[.04] text-neg"><LockKeyhole className="size-4" /></div>
            <div className="mt-3 text-sm font-semibold">Withdrawal — never</div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">Live execution остаётся отдельным feature gate; futures policy сама по себе не даёт order authority.</p>
          </Panel>
          <Panel title={ru ? "Клиентское хранение" : "Browser storage"}>
            <div className="grid size-10 place-items-center rounded-xl border border-info/20 bg-info/[.04] text-info"><ShieldCheck className="size-4" /></div>
            <div className="mt-3 text-sm font-semibold">No raw secrets</div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">Browser может хранить paper preferences/audit data, но не seed phrases, exchange secrets или server risk authority.</p>
          </Panel>
        </section>
  
        <Panel title="Production readiness" subtitle={ru ? "До controlled live execution" : "Before controlled live execution"}>
          <div className="grid gap-2 md:grid-cols-4">
            {[
              ["01", "KMS-backed credential vault"],
              ["02", "Venue-native leverage / liquidation reconciliation"],
              ["03", "Idempotent order lifecycle + reduce-only exits"],
              ["04", "Explicit live feature gate + operator arm"],
            ].map(([n, label]) => (
              <div key={n} className="rounded-xl border border-hairline bg-[#09090b] p-3"><div className="num text-xs text-primary">{n}</div><div className="mt-2 text-xs font-semibold">{label}</div></div>
            ))}
          </div>
        </Panel>
        </div>
      </details>
    </div>
  );
}
