import { FormEvent, useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/shared/logo";
import { supabase, supabaseConfigured } from "@/lib/supabase";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [
    { title: "Sign in — VETO" },
    { name: "description", content: "Create or access your private VETO trading workspace." },
  ]}),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "recover" | "reset";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmationPending, setConfirmationPending] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setMode("reset");
        setPassword("");
        setConfirmationPending(false);
        setMessage("Recovery session verified. Choose a new password.");
        setError(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  function authRedirectUrl() {
    return typeof window !== "undefined" ? `${window.location.origin}/auth` : undefined;
  }

  async function resendConfirmation() {
    setMessage(null); setError(null);
    if (!supabase || !email) {
      setError("Enter the email address you used for registration first.");
      return;
    }
    setBusy(true);
    try {
      const redirect = authRedirectUrl();
      const { error: authError } = await supabase.auth.resend({
        type: "signup",
        email,
        ...(redirect ? { options: { emailRedirectTo: redirect } } : {}),
      });
      if (authError) throw authError;
      setConfirmationPending(true);
      setMessage("A fresh confirmation email was sent. Use the newest link in your inbox.");
    } catch (value) {
      setError(value instanceof Error ? value.message : "Could not resend the confirmation email.");
    } finally { setBusy(false); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(null); setError(null);
    if (!supabase) { setError("Auth is not configured on this deployment yet."); return; }
    setBusy(true);
    try {
      if (mode === "recover") {
        const redirect = authRedirectUrl();
        const { error: authError } = await supabase.auth.resetPasswordForEmail(
          email,
          redirect ? { redirectTo: redirect } : {},
        );
        if (authError) throw authError;
        setMessage("Password recovery link sent. Open it from your email to choose a new password.");
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setConfirmationPending(false);
        setMessage("Password updated. Your VETO workspace is ready.");
        setPassword("");
        await navigate({ to: "/profile" });
      } else if (mode === "signup") {
        const redirect = authRedirectUrl();
        const { data, error: authError } = await supabase.auth.signUp({
          email,
          password,
          ...(redirect ? { options: { emailRedirectTo: redirect } } : {}),
        });
        if (authError) throw authError;
        if (data.session) {
          setConfirmationPending(false);
          await navigate({ to: "/onboarding" });
        } else {
          setConfirmationPending(true);
          setMessage("Check your email to confirm the account. If the link fails, resend a fresh one below.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) {
          if (authError.code === "email_not_confirmed") {
            setConfirmationPending(true);
            setError("Email is not confirmed yet. Send a fresh confirmation link below.");
            return;
          }
          throw authError;
        }
        setConfirmationPending(false);
        await navigate({ to: "/app" });
      }
    } catch (value) {
      setError(value instanceof Error ? value.message : "Authentication failed.");
    } finally { setBusy(false); }
  }

  const showEmail = mode !== "reset";
  const showPassword = mode !== "recover";

  return <main className="relative grid min-h-screen place-items-center overflow-hidden bg-background px-4 py-10">
    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(255,85,61,.09),transparent_34%)]"/>
    <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[1.8rem] border border-white/[.08] bg-[#07090b] shadow-[0_30px_120px_rgba(0,0,0,.42)] lg:grid-cols-[1fr_.8fr]">
      <section className="p-6 sm:p-9 lg:p-12">
        <Wordmark />
        <div className="mt-10 veto-kicker">PRIVATE TRADER WORKSPACE</div>
        <h1 className="mt-4 max-w-xl text-4xl font-semibold tracking-[-.05em] sm:text-5xl">Your decisions should survive the device you made them on.</h1>
        <p className="mt-5 max-w-xl text-sm leading-7 text-muted-foreground">An account keeps your risk policy, strategy context, connections and decision history attached to you instead of one browser. Public market intelligence remains available without registration.</p>
        <div className="mt-8 grid gap-2 sm:grid-cols-3">
          <Proof icon={<ShieldCheck className="size-4"/>} title="Private workspace" text="RLS isolates every user row."/>
          <Proof icon={<KeyRound className="size-4"/>} title="No exchange custody" text="Read-only connections first."/>
          <Proof icon={<Mail className="size-4"/>} title="Recoverable identity" text="Confirmation and password recovery supported."/>
        </div>
      </section>
      <section className="border-t border-white/[.07] bg-white/[.018] p-6 sm:p-9 lg:border-l lg:border-t-0 lg:p-10">
        {mode !== "reset" ? <div className="flex rounded-xl border border-white/[.07] bg-black/20 p-1">
          <button type="button" onClick={()=>{setMode("signup");setConfirmationPending(false);setMessage(null);setError(null)}} className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold ${mode==="signup"?"bg-white/[.07] text-foreground":"text-muted-foreground"}`}>Create account</button>
          <button type="button" onClick={()=>{setMode("signin");setMessage(null);setError(null)}} className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold ${mode==="signin"?"bg-white/[.07] text-foreground":"text-muted-foreground"}`}>Sign in</button>
        </div> : <div className="rounded-xl border border-primary/20 bg-primary/[.04] p-4"><div className="veto-kicker">PASSWORD RECOVERY</div><div className="mt-2 text-sm font-semibold">Set a new password for your VETO account.</div></div>}
        <form onSubmit={submit} className="mt-7 space-y-4">
          {showEmail ? <label className="block"><span className="label-xs">EMAIL</span><input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 h-12 w-full rounded-xl border border-white/[.08] bg-black/25 px-3 text-sm outline-none focus:border-primary/40" placeholder="you@example.com"/></label> : null}
          {showPassword ? <label className="block"><span className="label-xs">{mode === "reset" ? "NEW PASSWORD" : "PASSWORD"}</span><input type="password" required minLength={8} autoComplete={mode==="signup"||mode==="reset"?"new-password":"current-password"} value={password} onChange={e=>setPassword(e.target.value)} className="mt-2 h-12 w-full rounded-xl border border-white/[.08] bg-black/25 px-3 text-sm outline-none focus:border-primary/40" placeholder="8+ characters"/></label> : null}
          {mode==="signin"?<button type="button" onClick={()=>{setMode("recover");setConfirmationPending(false);setMessage(null);setError(null)}} className="text-xs text-muted-foreground hover:text-foreground">Forgot password?</button>:null}
          {mode==="recover"?<button type="button" onClick={()=>{setMode("signin");setMessage(null);setError(null)}} className="text-xs text-muted-foreground hover:text-foreground">← Back to sign in</button>:null}
          {error?<div className="rounded-xl border border-neg/20 bg-neg/[.05] p-3 text-xs text-neg">{error}</div>:null}
          {message?<div className="rounded-xl border border-pos/20 bg-pos/[.05] p-3 text-xs text-pos">{message}</div>:null}
          {confirmationPending && mode !== "reset" && mode !== "recover" ? <button type="button" disabled={busy || !supabaseConfigured || !email} onClick={resendConfirmation} className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-primary/25 bg-primary/[.05] px-3 text-xs font-semibold text-primary disabled:opacity-40">Resend confirmation email</button> : null}
          {!supabaseConfigured?<div className="rounded-xl border border-warn/20 bg-warn/[.05] p-3 text-[11px] leading-5 text-warn">This preview is missing the Supabase publishable environment variables. Public mode still works.</div>:null}
          <button disabled={busy || !supabaseConfigured} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-40">{busy?"Working…":mode==="signup"?"Create private workspace":mode==="recover"?"Send recovery link":mode==="reset"?"Save new password":"Sign in"}<ArrowRight className="size-4"/></button>
        </form>
        <p className="mt-3 text-center text-[10px] leading-4 text-muted-foreground">Email delivery requires production SMTP before public launch.</p>
        <Link to="/markets" className="mt-5 block text-center text-xs text-muted-foreground hover:text-foreground">Continue without an account → public market mode</Link>
      </section>
    </div>
  </main>;
}

function Proof({icon,title,text}:{icon:React.ReactNode;title:string;text:string}) { return <div className="rounded-xl border border-white/[.07] bg-white/[.018] p-3"><div className="text-primary">{icon}</div><div className="mt-3 text-xs font-semibold">{title}</div><p className="mt-1 text-[10px] leading-4 text-muted-foreground">{text}</p></div>; }
