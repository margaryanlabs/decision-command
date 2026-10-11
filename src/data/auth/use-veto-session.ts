import { useCallback, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export type VetoSessionIssue = "RESTORE_TIMEOUT" | "RESTORE_FAILED" | null;

/**
 * Client access is gated on a restored Supabase session, never on a loading
 * spinner. GoTrue refresh requests may time out under database pressure; a
 * bounded UI deadline offers retry/sign-in while retaining server-side gates.
 *
 * This hook never fabricates a session and never deletes saved credentials.
 */
export function useVetoSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [issue, setIssue] = useState<VetoSessionIssue>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!supabase) {
      setSession(null);
      setLoading(false);
      setIssue("RESTORE_FAILED");
      return;
    }
    let active = true;
    let changedByAuthEvent = false;
    const timeout = setTimeout(() => {
      if (!active || changedByAuthEvent) return;
      setLoading(false);
      setIssue("RESTORE_TIMEOUT");
      // Keep the boundary closed. A later valid auth event or session result
      // can still recover without requiring a page reload.
    }, 12_000);

    const { data: listener } = supabase.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "SIGNED_OUT") {
        changedByAuthEvent = true;
        clearTimeout(timeout);
        setSession(next);
        setIssue(null);
        setLoading(false);
      }
    });

    void supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active || changedByAuthEvent) return;
        clearTimeout(timeout);
        if (error) {
          setSession(null);
          setIssue("RESTORE_FAILED");
        } else {
          setSession(data.session);
          setIssue(null);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active || changedByAuthEvent) return;
        clearTimeout(timeout);
        setSession(null);
        setIssue("RESTORE_FAILED");
        setLoading(false);
      });
    return () => {
      active = false;
      clearTimeout(timeout);
      listener.subscription.unsubscribe();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setLoading(Boolean(supabase));
    setIssue(null);
    setAttempt(value => value + 1);
  }, []);

  return {
    session,
    user: (session?.user ?? null) as User | null,
    loading,
    issue,
    retry,
    authenticated: Boolean(session?.user),
    signOut: async () => { if (supabase) await supabase.auth.signOut(); },
  };
}
