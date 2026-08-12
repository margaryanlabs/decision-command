import { Link } from "@tanstack/react-router";
import { LogIn, UserRound } from "lucide-react";
import { useVetoSession } from "@/data/auth/use-veto-session";

export function AccountControl() {
  const auth = useVetoSession();

  if (auth.loading) {
    return <span className="hidden h-9 w-24 animate-pulse rounded-xl border border-white/[.06] bg-white/[.025] sm:block" aria-label="Loading account" />;
  }

  if (!auth.authenticated) {
    return <Link to="/auth" className="inline-flex h-9 items-center gap-2 rounded-xl border border-primary/20 bg-primary/[.06] px-3 text-[10px] font-semibold text-primary transition hover:bg-primary/[.1]">
      <LogIn className="size-3.5"/>
      <span className="hidden sm:inline">Create account</span>
    </Link>;
  }

  const email = auth.user?.email ?? "My VETO";
  return <Link to="/profile" className="inline-flex h-9 max-w-44 items-center gap-2 rounded-xl border border-white/[.08] bg-white/[.025] px-2.5 text-[10px] font-medium text-foreground transition hover:bg-white/[.045]">
    <span className="grid size-6 shrink-0 place-items-center rounded-lg border border-primary/20 bg-primary/[.06] text-primary"><UserRound className="size-3.5"/></span>
    <span className="hidden truncate sm:inline">{email}</span>
  </Link>;
}
