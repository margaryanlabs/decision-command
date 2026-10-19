import { createContext, useContext, type ReactNode } from "react";
import { useVetoSession } from "@/data/auth/use-veto-session";

type SessionState = ReturnType<typeof useVetoSession>;
const ShellSessionContext = createContext<SessionState | null>(null);

/** One session restoration for AppShell and its protected Route boundary.
 * Private data are still guarded by Supabase Auth / server-side RLS.
 */
export function VetoShellSessionProvider({ children }: { children: ReactNode }) {
  const session = useVetoSession();
  return <ShellSessionContext.Provider value={session}>{children}</ShellSessionContext.Provider>;
}

export function useVetoShellSession(): SessionState {
  const session = useContext(ShellSessionContext);
  if (!session) throw new Error("VetoShellSessionProvider is required for private routes");
  return session;
}
