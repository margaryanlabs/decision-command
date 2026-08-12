import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, BookOpenCheck, LogOut, PlugZap, ShieldCheck, UserRound } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useVetoSession } from "@/data/auth/use-veto-session";
import { loadRiskRules } from "@/domain/risk-rules";
import { STRATEGY_PLAYBOOKS } from "@/domain/strategy-playbooks";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/_shell/profile")({
  head: () => ({ meta: [
    { title: "My VETO — Trader Workspace" },
    { name: "description", content: "Personal VETO workspace for identity, risk policy, strategy playbooks and connected venues." },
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
type WorkspaceRoute = "/risk" | "/playbooks" | "/connections" | "/onboarding";

function ProfilePage() {
  const navigate = useNavigate();
  const auth = useVetoSession();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [syncState, setSyncState] = useState<"IDLE"|"SYNCING"|"SYNCED"|"ERROR">("IDLE");
  const [playbookState, setPlaybookState] = useState<"IDLE"|"SAVING"|"SAVED"|"ERROR">("IDLE");
  const riskRules = useMemo(() => loadRiskRules(), []);
  const activePlaybook = STRATEGY_PLAYBOOKS.find(p=>p.id===profile?.preferred_playbook_id) ?? null;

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

  if (!auth.loading && !auth.authenticated) return <div className="grid min-h-[65vh] place-items-center"><div className="max-w-lg text-center"><UserRound className="mx-auto size-8 text-primary"/><h1 className="mt-4 text-3xl font-semibold tracking-[-.04em]">Your trader workspace starts with an account.</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">Public market intelligence works without registration. Sign in only when you want VETO to remember your risk policy, strategy and private workspace across devices.</p><Link to="/auth" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">Create / sign in<ArrowRight className="size-4"/></Link></div></div>;

  return <div className="space-y-4 rise">
    <section className="relative overflow-hidden rounded-[1.6rem] border border-white/[.08] bg-[#08090b] p-5 sm:p-7"><div className="absolute -right-24 -top-32 size-80 rounded-full border border-primary/10"/><div className="relative flex flex-wrap items-end justify-between gap-5"><div><div className="veto-kicker">MY VETO / TRADER WORKSPACE</div><h1 className="mt-3 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">Your decision operating system.</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">Identity, risk policy, strategy context and read-only exchange coverage live here. Market data stays public; personal evidence stays scoped to your account.</p></div><div className="flex gap-2"><Tag tone="pos">PRIVATE WORKSPACE</Tag><Tag tone="info">RLS ISOLATED</Tag></div></div></section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <Panel bodyClassName="p-4"><Stat label="Signed in as" value={auth.user?.email ?? "—"}/></Panel>
      <Panel bodyClassName="p-4"><Stat label="Trading style" value={profile?.trading_style ?? "Not set"}/></Panel>
      <Panel bodyClassName="p-4"><Stat label="Risk policy" value={profile?.risk_preset ?? "LOCAL"}/></Panel>
      <Panel bodyClassName="p-4"><Stat label="Read-only venues" value={connections.filter(c=>c.status!=="DISCONNECTED").length}/></Panel>
      <Panel bodyClassName="p-4"><Stat label="Strategy" value={activePlaybook?.name ?? "Not selected"}/></Panel>
    </section>

    <div className="grid gap-3 xl:grid-cols-[1.05fr_.95fr]">
      <Panel title="Workspace continuity" subtitle="Move the useful state out of one browser and into your private account." action={<Tag tone={syncState==="SYNCED"?"pos":syncState==="ERROR"?"neg":"neutral"}>{syncState}</Tag>}>
        <div className="grid gap-3 sm:grid-cols-2"><Action icon={<ShieldCheck className="size-4"/>} title="Risk policy" text={`${riskRules.length} local rules ready to sync.`} to="/risk"/><Action icon={<BookOpenCheck className="size-4"/>} title="Strategy playbook" text={activePlaybook?.name ?? "Choose a playbook before your next decision."} to="/playbooks"/><Action icon={<PlugZap className="size-4"/>} title="Exchange coverage" text={`${connections.length} saved venue records.`} to="/connections"/><Action icon={<UserRound className="size-4"/>} title="Decision identity" text={profile?.focus_area ? `Focus: ${profile.focus_area}` : "Complete onboarding context."} to="/onboarding"/></div>
        <button onClick={()=>void syncLocalWorkspace()} disabled={syncState==="SYNCING"} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground disabled:opacity-40">{syncState==="SYNCING"?"Syncing…":"Sync this device to My VETO"}<ArrowRight className="size-3.5"/></button>
      </Panel>
      <Panel title="Account security" subtitle="VETO account identity is separate from exchange permissions."><div className="space-y-2 text-xs"><div className="rounded-xl border border-pos/20 bg-pos/[.04] p-3"><div className="font-semibold text-pos">Supabase Auth session</div><p className="mt-1 leading-5 text-muted-foreground">Recoverable login and private user-scoped rows.</p></div><div className="rounded-xl border border-info/20 bg-info/[.04] p-3"><div className="font-semibold text-info">Exchange access remains read-only</div><p className="mt-1 leading-5 text-muted-foreground">Registration does not grant VETO trading or withdrawal permission.</p></div></div><button onClick={async()=>{await auth.signOut(); await navigate({to:"/"});}} className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground"><LogOut className="size-4"/>Sign out</button></Panel>
    </div>

    <Panel title="Active strategy contract" subtitle="Select the playbook VETO should use as your default pre-trade strategy context." action={<Tag tone={playbookState==="ERROR"?"neg":playbookState==="SAVED"?"pos":"neutral"}>{playbookState}</Tag>}>
      <div className="grid gap-3 lg:grid-cols-3">
        {STRATEGY_PLAYBOOKS.map(playbook=>{
          const active = playbook.id === profile?.preferred_playbook_id;
          return <button key={playbook.id} type="button" onClick={()=>void choosePlaybook(playbook.id)} disabled={playbookState==="SAVING"} className={`rounded-2xl border p-4 text-left transition ${active?"border-primary/35 bg-primary/[.07] shadow-[inset_2px_0_0_var(--primary)]":"border-white/[.07] bg-black/15 hover:border-white/[.13]"}`}>
            <div className="flex items-center justify-between gap-3"><span className="text-sm font-semibold">{playbook.name}</span><Tag tone={active?"info":"neutral"}>{playbook.regime}</Tag></div>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{playbook.description}</p>
            <div className="mt-4 grid grid-cols-3 gap-2 text-[10px]"><div><span className="text-muted-foreground">Min R:R</span><div className="mt-1 font-semibold">1:{playbook.minRiskReward}</div></div><div><span className="text-muted-foreground">Max risk</span><div className="mt-1 font-semibold">{playbook.maxRiskPct}%</div></div><div><span className="text-muted-foreground">Max lev</span><div className="mt-1 font-semibold">{playbook.maxLeverage}x</div></div></div>
          </button>;
        })}
      </div>
    </Panel>
  </div>;
}

function Action({icon,title,text,to}:{icon:React.ReactNode;title:string;text:string;to:WorkspaceRoute}) { return <Link to={to} className="rounded-xl border border-white/[.07] bg-black/15 p-3 transition hover:border-white/[.13] hover:bg-white/[.025]"><div className="text-primary">{icon}</div><div className="mt-3 text-xs font-semibold">{title}</div><p className="mt-1 text-[10px] leading-5 text-muted-foreground">{text}</p></Link>; }
