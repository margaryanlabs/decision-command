import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import type { Finding, ResearchSnapshot } from "@/domain/veto-research-context";

export type Note = { question: string; finding: Finding; created: number };
export type Hypothesis = {
  condition: string;
  confirm: string;
  invalidate: string;
  horizon: string;
};
export type StudyRecord = {
  id: string;
  title: string;
  snapshot: ResearchSnapshot;
  created: number;
  notes: Note[];
  hypothesis?: Hypothesis;
};
type Session = {
  owner: string | null | undefined;
  snapshot: ResearchSnapshot | null;
  resume: boolean;
  notes: Note[];
  draft: string;
  library: StudyRecord[];
};
function initial(owner?: string | null): Session {
  return { owner, snapshot: null, resume: false, notes: [], draft: "", library: [] };
}
const SessionContext = createContext<[Session, Dispatch<SetStateAction<Session>>]>([
  initial(),
  () => {},
]);
export const useResearchSession = () => useContext(SessionContext);

// One in-memory session per React root. Never serialize through SSR, URLs,
// browser storage or the model gateway. An auth transition discards all drafts.
export function ResearchSessionProvider({ children }: { children: ReactNode }) {
  const [state, set] = useState<Session>(() => initial());
  useEffect(() => {
    const client =
      import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true" ? vetoChartsSupabase() : null;
    if (!client) {
      set(initial(null));
      return;
    }
    const listener = client.auth.onAuthStateChange((event, session) => {
      const owner = event === "SIGNED_OUT" ? null : (session?.user.id ?? null);
      set((old) => (old.owner === owner && event !== "SIGNED_OUT" ? old : initial(owner)));
    });
    return () => listener.data.subscription.unsubscribe();
  }, []);
  return <SessionContext.Provider value={[state, set]}>{children}</SessionContext.Provider>;
}
