import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, BookOpenCheck, CheckCircle2, Gauge, History, Link2, LogOut, PlugZap, Settings2, ShieldCheck, UserRound } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useVetoSession } from "@/data/auth/use-veto-session";
import { calculateDecisionBaseline, loadDecisionMemory } from "@/domain/decision-memory";
import { loadRiskRules } from "@/domain/risk-rules";
import { STRATEGY_PLAYBOOKS } from "@/domain/strategy-playbooks";
import { fmtUsd } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/profile")({
  head: () => ({ meta: [
    { title: "My VETO — Trader Workspace" },
    { name: "description", content: "Personal VETO workspace for identity, risk policy, strategy playbooks, decision memory and connected venues." },
  ]}),
  component: ProfilePage,
});

type Profile = {
  trading_style: string | null;
  risk_preset: string;
  focus_area: string | null;
  preferred_playbook_id: string | null;
};

type Connection = { venue:string; status:string; connection_mode:string };
type WorkspaceRoute = "/risk" | "/playbooks" | "/connections" | "/onboarding" | "/behavior-memory" | "/terminal";

function baselineLabel(confidence: string, ru: boolean) {
  if (confidence === "INSUFFICIENT") return ru ? "Формируется" : "Forming";
  if (confidence === "ESTABLISHED") return ru ? "Подтверждён" : "Established";
  return confidence.replaceAll("_", " ").toLowerCase();
}
function syncLabel(state: "IDLE"|"SYNCING"|"SYNCED"|"ERROR", ru: boolean) {
  if (state === "SYNCING") return ru ? "Синхронизация" : "Syncing";
  if (state === "SYNCED") return ru ? "Синхронизировано" : "Synced";
  if (state === "ERROR") return ru ? "Нужна повторная попытка" : "Retry needed";
  return ru ? "Готово к синхронизации" : "Ready to sync";
}
function saveLabel(state: "IDLE"|"SAVING"|"SAVED"|"ERROR", ru: boolean) {
  if (state === "SAVING") return ru ? "Сохраняем" : "Saving";
  if (state === "SAVED") return ru ? "Сохранено" : "Saved";
  if (state === "ERROR") return ru ? "Не сохранено" : "Not saved";
  return ru ? "Выберите стратегию" : "Choose strategy";
}

function ProfilePage() {
  const navigate = useNavigate();
  const auth = useVetoSession();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [profile, setProfile] = useState<Profile | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [syncState, setSyncState] = useState<"IDLE"|"SYNCING"|"SYNCED"|"ERROR">("IDLE");
  const [playbookState, setPlaybookState] = useState<"IDLE"|"SAVING"|"SAVED"|"ERROR">("IDLE");
  const riskRules = useMemo(() => loadRiskRules(), []);
  const memory = useMemo(() => loadDecisionMemory(), []);
  const baseline = useMemo(() => calculateDecisionBaseline(memory), [memory]);
  const activePlaybook = STRATEGY_PLAYBOOKS.find(p=>p.id===profile?.preferred_playbook_id) ?? null;
  const activeConnections = connections.filter(c=>c.status!=="DISCONNECTED");
  const setupChecks = [Boolean(profile?.trading_style), Boolean(profile?.risk_preset), Boolean(activePlaybook), activeConnections.length > 0, baseline.sampleSize > 0];
  const setupScore = Math.round((setupChecks.filter(Boolean).length / setupChecks.length) * 100);
  const nextStep = !profile?.trading_style
    ? {
        title: ru ? "Завершить профиль трейдера" : "Complete trader profile",
        text: ru ? "Укажите стиль торговли и фокус решений, чтобы VETO мог учитывать персональный риск." : "Set your trading style and decision focus so VETO can contextualize risk.",
        to: "/onboarding" as WorkspaceRoute,
      }
    : !activePlaybook
      ? {
          title: ru ? "Выбрать Strategy Playbook" : "Choose a Strategy Playbook",
          text: ru ? "Дайте Risk Gate стратегический контракт до следующей проверки сделки." : "Give Risk Gate a strategy contract before the next trade review.",
          to: "/playbooks" as WorkspaceRoute,
        }
      : activeConnections.length === 0
        ? {
            title: ru ? "Подключить read-only аккаунт" : "Connect a read-only account",
            text: ru ? "Для персонального portfolio risk нужны наблюдаемые equity и позиции." : "Personal portfolio risk needs observed equity and positions.",
            to: "/connections" as WorkspaceRoute,
          }
        : baseline.sampleSize === 0
          ? {
              title: ru ? "Разобрать первую сделку" : "Review your first trade",
              text: ru ? "Создайте первую запись Decision Memory и начните формировать персональную базу." : "Create the first Decision Memory record and start building a personal baseline.",
              to: "/risk" as WorkspaceRoute,
            }
          : {
              title: ru ? "Проверить следующую сделку" : "Review the next trade",
              text: ru ? "Workspace настроен. Продолжайте цикл evidence → risk → execution." : "Your workspace is configured. Continue the evidence → risk → execution loop.",
              to: "/risk" as WorkspaceRoute,
            };

  useEffect(() => {
    if (!auth.user || !supabase) return;
    const userId = auth.user.id;
    void Promise.all([
      supabase.from("veto_profiles").select("trading_style,risk_preset,focus_area,preferred_playbook_id").eq("user_id", userId).maybeSingle(),
      supabase.from("veto_connections").select("venue,status,connection_mode").eq("user_id", userId),
    ]).then(([p,c])=>{
      if (p.data) setProfile(p.data as Profile);
      if (c.data) setConnections(c.data as Connection[]);
    });
  }, [auth.user]);

  async function syncLocalWorkspace() {
    if (!auth.user || !supabase) return;
    setSyncState("SYNCING");
    try {
      const raw = window.localStorage.getItem("veto:onboarding-profile:v2");
      const local = raw ? JSON.parse(raw) as {style?:string;risk?:string;focus?:string;completedAt?:number} : {};
      const next: Profile = {
        trading_style: local.style ?? profile?.trading_style ?? null,
        risk_preset: local.risk ?? profile?.risk_preset ?? "BALANCED",
        focus_area: local.focus ?? profile?.focus_area ?? null,
        preferred_playbook_id: profile?.preferred_playbook_id ?? null,
      };
      const { error: profileError } = await supabase.from("veto_profiles").upsert({
        user_id: auth.user.id,
        ...next,
        onboarding_completed_at: local.completedAt ? new Date(local.completedAt).toISOString() : null,
        updated_at: new Date().toISOString(),
      }, { onConflict:"user_id" });
      if (profileError) throw profileError;
      const { error: settingsError } = await supabase.from("veto_user_settings").upsert({
        user_id: auth.user.id,
        risk_rules: riskRules,
        updated_at: new Date().toISOString(),
      }, { onConflict:"user_id" });
      if (settingsError) throw settingsError;
      setProfile(next);
      setSyncState("SYNCED");
    } catch { setSyncState("ERROR"); }
  }

  async function choosePlaybook(playbookId: string) {
    if (!auth.user || !supabase) return;
    setPlaybookState("SAVING");
    const next: Profile = {
      trading_style: profile?.trading_style ?? null,
      risk_preset: profile?.risk_preset ?? "BALANCED",
      focus_area: profile?.focus_area ?? null,
      preferred_playbook_id: playbookId,
    };
    const { error } = await supabase.from("veto_profiles").upsert({
      user_id: auth.user.id,
      ...next,
      updated_at: new Date().toISOString(),
    }, { onConflict:"user_id" });
    if (error) {
      setPlaybookState("ERROR");
      return;
    }
    setProfile(next);
    window.localStorage.setItem("veto:preferred-playbook:v1", playbookId);
    setPlaybookState("SAVED");
  }

  if (!auth.loading && !auth.authenticated) return <div className="grid min-h-[65vh] place-items-center"><div className="max-w-lg text-center"><UserRound className="mx-auto size-8 text-primary"/><h1 className="mt-4 text-3xl font-semibold tracking-[-.04em]">{ru ? "Персональный workspace начинается с аккаунта." : "Your trader workspace starts with an account."}</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">{ru ? "Публичная market intelligence работает без регистрации. Войдите, когда хотите сохранить risk policy, стратегию и приватный workspace между устройствами." : "Public market intelligence works without registration. Sign in when you want VETO to remember your risk policy, strategy and private workspace across devices."}</p><Link to="/auth" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">{ru ? "Создать аккаунт / войти" : "Create / sign in"}<ArrowRight className="size-4"/></Link></div></div>;

  return <div className="space-y-4 rise">
    <section className="relative overflow-hidden rounded-[1.7rem] border border-white/[.08] bg-[#08090b] p-5 sm:p-7"><div className="absolute -right-24 -top-32 size-80 rounded-full border border-primary/10"/><div className="relative flex flex-wrap items-end justify-between gap-5"><div><div className="veto-kicker">MY VETO / ACCOUNT</div><h1 className="mt-3 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">{ru ? "Ваша персональная decision-система." : "Your decision operating system."}</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">{ru ? "Identity, risk policy, стратегия, Decision Memory и read-only покрытие бирж — в одном приватном workspace." : "Identity, risk policy, strategy context, Decision Memory and read-only exchange coverage in one private workspace."}</p></div><div className="flex gap-2"><Tag tone="pos">{ru ? "Личный workspace" : "Private workspace"}</Tag><Tag tone="info">{setupScore}% {ru ? "готово" : "ready"}</Tag></div></div>
      <div className="relative mt-6 grid gap-3 lg:grid-cols-[1fr_auto]"><div className="rounded-2xl border border-primary/20 bg-primary/[.045] p-4"><div className="flex items-center gap-2 text-primary"><Gauge className="size-4"/><span className="text-[10px] font-semibold uppercase tracking-[.16em]">{ru ? "СЛЕДУЮЩЕЕ ДЕЙСТВИЕ" : "NEXT BEST ACTION"}</span></div><div className="mt-3 text-lg font-semibold">{nextStep.title}</div><p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">{nextStep.text}</p></div><Link to={nextStep.to} className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-sm font-semibold text-primary-foreground">{ru ? "Продолжить" : "Continue"}<ArrowRight className="size-4"/></Link></div>
    </section>

    <nav className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4" aria-label={ru ? "Разделы аккаунта" : "Account sections"}>
      <Link to="/profile" className="flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/[.035] p-3.5 text-sm font-semibold"><UserRound className="size-4 text-primary"/><span>{ru ? "My VETO" : "My VETO"}</span></Link>
      <Link to="/account" className="flex items-center gap-3 rounded-2xl border border-white/[.08] bg-white/[.018] p-3.5 text-sm font-semibold transition hover:border-white/[.15]"><Link2 className="size-4 text-muted-foreground"/><span>{ru ? "Биржевые аккаунты" : "Exchange accounts"}</span></Link>
      <Link to="/connections" className="flex items-center gap-3 rounded-2xl border border-white/[.08] bg-white/[.018] p-3.5 text-sm font-semibold transition hover:border-white/[.15]"><PlugZap className="size-4 text-muted-foreground"/><span>{ru ? "Подключения" : "Connections"}</span></Link>
      <Link to="/settings" className="flex items-center gap-3 rounded-2xl border border-white/[.08] bg-white/[.018] p-3.5 text-sm font-semibold transition hover:border-white/[.15]"><Settings2 className="size-4 text-muted-foreground"/><span>{ru ? "Настройки и security" : "Settings & security"}</span></Link>
    </nav>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      <Panel bodyClassName="p-4"><Stat label={ru ? "Аккаунт" : "Signed in as"} value={auth.user?.email ?? "—"}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru ? "Стиль торговли" : "Trading style"} value={profile?.trading_style ?? (ru ? "Не задано" : "Not set")}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru ? "Risk policy" : "Risk policy"} value={profile?.risk_preset ?? (ru ? "Не задано" : "Not set")}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru ? "Read-only площадки" : "Read-only venues"} value={activeConnections.length}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru ? "Решения" : "Decisions"} value={baseline.sampleSize}/></Panel>
      <Panel bodyClassName="p-4"><Stat label={ru ? "Персональная база" : "Baseline"} value={baselineLabel(baseline.confidence, ru)}/></Panel>
    </section>

    <div className="grid gap-3 xl:grid-cols-[1.05fr_.95fr]">
      <Panel title={ru ? "Готовность workspace" : "Workspace readiness"} subtitle={ru ? "Закройте evidence-слои, которые VETO нужны для персонализации решений." : "Finish the evidence layers VETO needs before it can personalize decisions."}>
        <div className="mb-4 h-2 overflow-hidden rounded-full bg-white/[.05]"><div className="h-full rounded-full bg-primary transition-all" style={{width:`${setupScore}%`}}/></div>
        <div className="grid gap-2 sm:grid-cols-2"><Readiness label={ru ? "Профиль трейдера" : "Trader profile"} ok={Boolean(profile?.trading_style)} ru={ru}/><Readiness label={ru ? "Risk policy" : "Risk policy"} ok={Boolean(profile?.risk_preset)} ru={ru}/><Readiness label={ru ? "Стратегия" : "Strategy playbook"} ok={Boolean(activePlaybook)} ru={ru}/><Readiness label={ru ? "Read-only аккаунт" : "Read-only account"} ok={activeConnections.length>0} ru={ru}/><Readiness label={ru ? "Decision Memory запущена" : "Decision Memory started"} ok={baseline.sampleSize>0} ru={ru}/><Readiness label={ru ? "Персональная база сформирована" : "Personal baseline established"} ok={baseline.confidence!=="INSUFFICIENT"} ru={ru}/></div>
      </Panel>
      <Panel title={ru ? "Снимок Decision Memory" : "Decision Memory snapshot"} subtitle={ru ? "Что VETO реально извлёк из завершённых решений." : "What VETO has actually learned from your resolved decisions."} action={<Link to="/behavior-memory" className="text-[10px] font-semibold text-primary">{ru ? "ОТКРЫТЬ ПАМЯТЬ →" : "OPEN MEMORY →"}</Link>}>
        <div className="grid grid-cols-2 gap-3"><Stat label={ru ? "Завершено" : "Resolved"} value={baseline.resolvedDecisions}/><Stat label="VETOs" value={baseline.vetoCount}/><Stat label={ru ? "Overrides" : "Overrides"} value={baseline.overrideCount}/><Stat label={ru ? "Реализовано net" : "Net realized"} value={baseline.netRealizedPnlUsd == null ? "—" : fmtUsd(baseline.netRealizedPnlUsd)}/></div>
        <div className="mt-4 rounded-xl border border-white/[.07] bg-black/15 p-3 text-[11px] leading-5 text-muted-foreground">{baseline.confidence==="INSUFFICIENT"
  ? (ru ? "VETO пока не заявляет персональный edge. Сначала нужно накопить минимум 10 завершённых решений." : "VETO will not claim a personal edge yet. Resolve at least 10 decisions before an early behavioral baseline is shown.")
  : (ru ? `Персональная база: ${baselineLabel(baseline.confidence, ru)}. Следующие проверки сделок уже могут учитывать этот слой evidence.` : `Personal baseline: ${baselineLabel(baseline.confidence, ru)}. Future trade reviews can use this evidence layer.`)}</div>
      </Panel>
    </div>

    <div className="grid gap-3 xl:grid-cols-[1.05fr_.95fr]">
      <Panel title={ru ? "Синхронизация workspace" : "Workspace continuity"} subtitle={ru ? "Перенесите полезное состояние из одного браузера в приватный аккаунт." : "Move useful state out of one browser and into your private account."} action={<Tag tone={syncState==="SYNCED"?"pos":syncState==="ERROR"?"neg":"neutral"}>{syncLabel(syncState, ru)}</Tag>}>
        <div className="grid gap-3 sm:grid-cols-2"><Action icon={<ShieldCheck className="size-4"/>} title="Risk policy" text={ru ? `${riskRules.length} локальных правил готовы к синхронизации.` : `${riskRules.length} local rules ready to sync.`} to="/risk"/><Action icon={<BookOpenCheck className="size-4"/>} title={ru ? "Strategy playbook" : "Strategy playbook"} text={activePlaybook?.name ?? (ru ? "Выберите playbook до следующего решения." : "Choose a playbook before your next decision.")} to="/playbooks"/><Action icon={<PlugZap className="size-4"/>} title={ru ? "Покрытие бирж" : "Exchange coverage"} text={ru ? `${connections.length} сохранённых подключений.` : `${connections.length} saved venue records.`} to="/connections"/><Action icon={<History className="size-4"/>} title="Decision Memory" text={ru ? `${baseline.sampleSize} решений · ${baseline.resolvedDecisions} завершено.` : `${baseline.sampleSize} decisions · ${baseline.resolvedDecisions} resolved.`} to="/behavior-memory"/></div>
        <button onClick={()=>void syncLocalWorkspace()} disabled={syncState==="SYNCING"} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground disabled:opacity-40">{syncState==="SYNCING" ? (ru ? "Синхронизация…" : "Syncing…") : (ru ? "Синхронизировать устройство с My VETO" : "Sync this device to My VETO")}<ArrowRight className="size-3.5"/></button>
      </Panel>
      <Panel title={ru ? "Безопасность аккаунта" : "Account security"} subtitle={ru ? "Identity VETO отделена от биржевых permissions." : "VETO account identity is separate from exchange permissions."}><div className="space-y-2 text-xs"><div className="rounded-xl border border-pos/20 bg-pos/[.04] p-3"><div className="font-semibold text-pos">{ru ? "Сессия Supabase Auth" : "Supabase Auth session"}</div><p className="mt-1 leading-5 text-muted-foreground">{ru ? "Восстанавливаемый вход и приватные user-scoped данные." : "Recoverable login and private user-scoped rows."}</p></div><div className="rounded-xl border border-info/20 bg-info/[.04] p-3"><div className="font-semibold text-info">{ru ? "Доступ к биржам остаётся read-only" : "Exchange access remains read-only"}</div><p className="mt-1 leading-5 text-muted-foreground">{ru ? "Регистрация не даёт VETO права торговать или выводить средства." : "Registration does not grant VETO trading or withdrawal permission."}</p></div></div><button onClick={async()=>{await auth.signOut(); await navigate({to:"/"});}} className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground"><LogOut className="size-4"/>{ru ? "Выйти" : "Sign out"}</button></Panel>
    </div>

    <Panel title={ru ? "Активный strategy contract" : "Active strategy contract"} subtitle={ru ? "Выберите playbook, который VETO будет использовать как default pre-trade контекст." : "Select the playbook VETO should use as your default pre-trade strategy context."} action={<Tag tone={playbookState==="ERROR"?"neg":playbookState==="SAVED"?"pos":"neutral"}>{saveLabel(playbookState, ru)}</Tag>}>
      <div className="grid gap-3 lg:grid-cols-3">
        {STRATEGY_PLAYBOOKS.map(playbook=>{
          const active = playbook.id === profile?.preferred_playbook_id;
          return <button key={playbook.id} type="button" onClick={()=>void choosePlaybook(playbook.id)} disabled={playbookState==="SAVING"} className={`rounded-2xl border p-4 text-left transition ${active?"border-primary/35 bg-primary/[.07] shadow-[inset_2px_0_0_var(--primary)]":"border-white/[.07] bg-black/15 hover:border-white/[.13]"}`}>
            <div className="flex items-center justify-between gap-3"><span className="text-sm font-semibold">{playbook.name}</span><Tag tone={active?"info":"neutral"}>{playbook.regime}</Tag></div>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{playbook.description}</p>
            <div className="mt-4 grid grid-cols-3 gap-2 text-[10px]"><div><span className="text-muted-foreground">{ru ? "Мин. R:R" : "Min R:R"}</span><div className="mt-1 font-semibold">1:{playbook.minRiskReward}</div></div><div><span className="text-muted-foreground">{ru ? "Макс. риск" : "Max risk"}</span><div className="mt-1 font-semibold">{playbook.maxRiskPct}%</div></div><div><span className="text-muted-foreground">{ru ? "Макс. плечо" : "Max lev"}</span><div className="mt-1 font-semibold">{playbook.maxLeverage}x</div></div></div>
          </button>;
        })}
      </div>
    </Panel>
  </div>;
}

function Readiness({label,ok,ru}:{label:string;ok:boolean;ru:boolean}) { return <div className="flex items-center justify-between rounded-xl border border-white/[.07] bg-black/15 px-3 py-2.5 text-xs"><span className="text-muted-foreground">{label}</span><span className={ok?"text-pos":"text-warn"}>{ok?<CheckCircle2 className="size-4"/>:(ru ? "Настроить" : "Set up")}</span></div>; }
function Action({icon,title,text,to}:{icon:React.ReactNode;title:string;text:string;to:WorkspaceRoute}) { return <Link to={to} className="rounded-xl border border-white/[.07] bg-black/15 p-3 transition hover:border-white/[.13] hover:bg-white/[.025]"><div className="text-primary">{icon}</div><div className="mt-3 text-xs font-semibold">{title}</div><p className="mt-1 text-[10px] leading-5 text-muted-foreground">{text}</p></Link>; }
