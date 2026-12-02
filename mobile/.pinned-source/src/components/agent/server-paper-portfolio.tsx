import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Cloud, LockKeyhole, RefreshCcw, ShieldCheck } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { PAPER_STARTING_CASH } from "@/domain/paper-session";
import { ServerPaperActivityPanel } from "@/components/agent/server-paper-activity-panel";
import { ServerPaperAutomation } from "@/components/agent/server-paper-automation";
import {
  parseServerPaperPortfolio, serverPaperCreateAllowed,
  type ServerPaperPortfolio,
} from "@/domain/server-paper-portfolio";

type AccountStatus = "CHECKING" | "AUTH_REQUIRED" | "EMPTY" | "ACTIVE" | "ERROR" | "MISSING_ENV";
const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);

export function ServerPaperPortfolio({ ru }: { ru: boolean }) {
  const [account, setAccount] = useState<ServerPaperPortfolio | null>(null);
  const [status, setStatus] = useState<AccountStatus>(supabaseConfigured ? "CHECKING" : "MISSING_ENV");
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState(1000);
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);

  // Re-read owner-scoped data after auth state transitions; no service-role key.
  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      setRevision(v => v + 1);
      setAccount(null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async (isCurrent: () => boolean) => {
    if (!supabase) {
      if (isCurrent()) setStatus("MISSING_ENV");
      return;
    }
    if (isCurrent()) {
      setStatus("CHECKING");
      setMessage("");
    }
    try {
      // getUser validates the session with Auth rather than reading raw browser storage.
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (!isCurrent()) return;
      if (authError || !user) {
        setAccount(null);
        setStatus("AUTH_REQUIRED");
        return;
      }
      const { data, error } = await supabase.rpc("veto_get_paper_portfolio");
      if (!isCurrent()) return;
      if (error) throw error;
      const result = parseServerPaperPortfolio(data);
      setAccount(result);
      setStatus(result ? "ACTIVE" : "EMPTY");
    } catch {
      if (!isCurrent()) return;
      setAccount(null);
      setStatus("ERROR");
      setMessage(ru
        ? "Не удалось получить серверный Paper-портфель. Попробуйте обновить состояние."
        : "Could not verify the server paper portfolio. Please retry.");
    }
  }, [ru]);

  useEffect(() => {
    let active = true;
    void refresh(() => active);
    return () => { active = false; };
  }, [revision, refresh]);

  async function create() {
    if (!supabase || busy || !serverPaperCreateAllowed(status, account) ||
        !PAPER_STARTING_CASH.some(v => v === amount)) return;
    // This is create-only; unlike legacy upsert, an existing ACTIVE portfolio is never reset.
    if (!window.confirm(ru
      ? "Создать отдельный виртуальный счёт VETO на сервере? Он не связан с браузерной лабораторией или реальными средствами."
      : "Create a separate server-side VETO paper account? It is not connected to your browser practice or real money.")) return;
    setBusy(true);
    setMessage("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error("AUTH_REQUIRED");
      // Re-read before mutating; fail closed if another tab already initialized it.
      const latest = await supabase.rpc("veto_get_paper_portfolio");
      if (latest.error) throw latest.error;
      if (parseServerPaperPortfolio(latest.data)) {
        setMessage(ru ? "Счёт уже существует. Обновите данные." : "Account already exists. Refresh first.");
        setRevision(v => v + 1);
        return;
      }
      const { data: creation, error } = await supabase.rpc("veto_create_paper_portfolio_once", {
        p_starting_equity_usd: amount,
        p_name: "VETO Paper Portfolio",
      });
      if (error) throw error;
      if (!Array.isArray(creation) || creation.length !== 1 ||
          typeof creation[0]?.created !== "boolean" ||
          typeof creation[0]?.paper_portfolio_id !== "string")
        throw new Error("PAPER_ACCOUNT_CREATION_UNCONFIRMED");
      setRevision(v => v + 1);
    } catch {
      setMessage(ru
        ? "Создание не подтверждено. Проверьте авторизацию и текущее состояние."
        : "Creation was not confirmed. Check authorization and current state.");
      setRevision(v => v + 1);
    } finally {
      setBusy(false);
    }
  }

  return <Panel
    title={ru ? "СЕРВЕРНЫЙ ВИРТУАЛЬНЫЙ СЧЁТ" : "SERVER PAPER ACCOUNT"}
    subtitle={ru
      ? "Существующий защищённый Paper-портфель VETO · отдельный от локальной практики"
      : "Existing owner-scoped VETO Paper portfolio · separate from local practice"}
    action={<Cloud size={16} className="text-info" />}
  >
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Tag tone={status === "ACTIVE" ? "info" : status === "ERROR" ? "neg" : "warn"}>
          {status === "ACTIVE" ? "PAPER_ONLY · SERVER" : status === "EMPTY" ? "NOT CREATED"
            : status === "CHECKING" ? "CHECKING" : status === "AUTH_REQUIRED" ? "SIGN IN"
              : status === "ERROR" ? "UNAVAILABLE" : "NOT CONFIGURED"}
        </Tag>
        <span className="text-xs text-muted-foreground">
          {ru ? "Данные только своего аккаунта" : "Current account only"}
        </span>
      </div>
      <button type="button" disabled={busy || status === "CHECKING"}
        onClick={() => setRevision(v => v + 1)}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/15 px-3 text-xs font-semibold disabled:opacity-40">
        <RefreshCcw size={14} />{ru ? "Обновить" : "Refresh"}
      </button>
    </div>

    <p className="mt-3 text-xs leading-5 text-muted-foreground">
      {ru
        ? "Это уже существующий серверный Paper-портфель. Реальные ордера, право торговли и подтверждённая прибыльность здесь отсутствуют. Автоматический расчёт исполнения на сервере пока отдельно проверяется."
        : "This is the existing server-side Paper portfolio. It grants no real orders, trading rights, or validated profitability. Server-side fill execution is a separate pending integration."}
    </p>
    {status === "CHECKING" && <p role="status" className="mt-4 text-xs text-muted-foreground">
      {ru ? "Проверяем авторизацию и счёт…" : "Checking authentication and account…"}
    </p>}
    {status === "AUTH_REQUIRED" && <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 p-4 text-xs">
      <LockKeyhole size={16} />
      <span>{ru ? "Войдите в VETO, чтобы увидеть свой серверный счёт." : "Sign in to VETO to view your own server account."}</span>
      <Link to="/auth" className="font-semibold text-primary underline">{ru ? "Вход" : "Sign in"}</Link>
    </div>}
    {status === "MISSING_ENV" && <p className="mt-4 text-xs text-warn">
      {ru ? "Подключение Supabase недоступно." : "Supabase connection is unavailable."}
    </p>}
    {status === "ERROR" && <p role="alert" className="mt-4 text-xs text-warn">{message}</p>}
    {status === "EMPTY" && <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4">
      <p className="text-xs font-semibold">{ru ? "Создайте постоянный виртуальный счёт" : "Create a persistent virtual account"}</p>
      <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
        {ru
          ? "Баланс хранится на сервере, но не связан с вашими локальными сделками. Без автоматических ордеров."
          : "Balance is stored on the server, but local practice fills remain separate. No automated orders."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="grid gap-1 text-[11px]">
          <span>{ru ? "Стартовый баланс" : "Starting balance"}</span>
          <select value={amount} onChange={e => setAmount(Number(e.target.value))}
            className="min-h-11 rounded-lg border border-white/20 bg-[#10141a] px-3 text-[color:var(--paper-ink)]">
            {PAPER_STARTING_CASH.map(v => <option value={v} key={v}>{money(v)}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => void create()} disabled={busy}
          className="mt-auto min-h-11 rounded-xl border border-info/40 bg-info/10 px-4 text-xs font-semibold disabled:opacity-40">
          {busy ? (ru ? "Создаём…" : "Creating…") : (ru ? "Создать серверный Paper" : "Create server Paper")}
        </button>
      </div>
      {message && <p role="alert" className="mt-3 text-xs text-warn">{message}</p>}
    </div>}
    {status === "ACTIVE" && account && <div className="mt-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={ru ? "Стартовый капитал" : "Initial virtual funds"} value={money(account.starting_equity_usd)} />
        <Stat label={ru ? "Серверный cash" : "Server cash"} value={money(account.cash_usd)}
          sub={ru ? "Не равно equity открытых позиций" : "Not open-position equity"} />
        <Stat label={ru ? "Реализованный P&L" : "Realized P&L"} value={money(account.realized_pnl_usd)}
          sub={ru ? "Данные серверного учёта" : "Server accounting only"} />
        <Stat label={ru ? "Комиссии" : "Modeled fees"} value={money(account.fees_usd)} />
      </div>
      <div className="flex flex-wrap gap-2 rounded-xl border border-white/10 p-3 text-[11px] text-muted-foreground">
        <ShieldCheck size={14} />
        <span>{ru ? "PAPER ONLY · без прав на реальные ордера" : "PAPER ONLY · no live order authority"}</span>
        <span>·</span>
        <time dateTime={account.updated_at}>
          {ru ? "Последняя запись:" : "Last account update:"} {new Date(account.updated_at).toLocaleString(ru ? "ru-RU" : "en-US")}
        </time>
      </div>
      <ServerPaperActivityPanel key={account.paper_portfolio_id}
        portfolioId={account.paper_portfolio_id} ru={ru}/>
      <ServerPaperAutomation portfolioId={account.paper_portfolio_id} ru={ru}/>
      <p className="text-[11px] leading-5 text-muted-foreground">
        {ru
          ? "Локальная практика не меняет серверный портфель. Автоматические стратегии и реальные ордера здесь не активируются."
          : "Browser practice cannot change the server portfolio. This panel does not activate strategies or live orders."}
      </p>
    </div>}
  </Panel>;
}
