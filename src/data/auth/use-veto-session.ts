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
    const client = supabase;
    if (!client) {
      setSession(null);
      setLoading(false);
      setIssue("RESTORE_FAILED");
      return;
    }
    let active = true;
    let listener: { unsubscribe: () => void } | null = null;
    // Always keep a UI deadline. Concurrent INITIAL_SESSION notifications can
    // race with token refresh; auth events must never silence this watchdog.
    const timeout = setTimeout(() => {
      if (!active) return;
      setSession(null);
      setLoading(false);
      setIssue("RESTORE_TIMEOUT");
    }, 12_000);

    // Important: await the client's initial restoration BEFORE subscribing.
    // Registering onAuthStateChange while Supabase holds its refresh Web Lock
    // can deadlock initialization when the stored token is about to expire.
    // A single Shell provider also prevents duplicate restore/subscription work.
    void client.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        clearTimeout(timeout);
        if (error) {
          setSession(null);
          setIssue("RESTORE_FAILED");
        } else {
          setSession(data.session);
          setIssue(null);
        }
        setLoading(false);
        const subscription = client.auth.onAuthStateChange((event, nextSession) => {
          if (!active) return;
          if (event === "INITIAL_SESSION" || event === "SIGNED_IN" ||
              event === "TOKEN_REFRESHED" || event === "SIGNED_OUT" ||
              event === "USER_UPDATED") {
            setSession(nextSession);
            setIssue(null);
            setLoading(false);
          }
        });
        listener = subscription.data.subscription;
      })
      .catch(() => {
        if (!active) return;
        clearTimeout(timeout);
        setSession(null);
        setIssue("RESTORE_FAILED");
        setLoading(false);
      });
    return () => {
      active = false;
      clearTimeout(timeout);
      listener?.unsubscribe();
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
