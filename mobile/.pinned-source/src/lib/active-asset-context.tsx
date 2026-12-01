import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouterState } from "@tanstack/react-router";
import { DECISION_SYMBOLS, normalizeAssetSymbol } from "@/domain/asset-catalog";

const STORAGE_KEY = "veto:active-asset:v1";
const DEFAULT_SYMBOL = "BTC";
const allowed = new Set(DECISION_SYMBOLS.map((symbol) => symbol.toUpperCase()));

type ActiveAssetContextValue = {
  symbol: string;
  symbols: string[];
  setSymbol: (symbol: string) => void;
};

const ActiveAssetContext = createContext<ActiveAssetContextValue | null>(null);

function storedSymbol() {
  if (typeof window === "undefined") return DEFAULT_SYMBOL;
  const value = normalizeAssetSymbol(window.localStorage.getItem(STORAGE_KEY) ?? "");
  return allowed.has(value) ? value : DEFAULT_SYMBOL;
}

function symbolFromPath(pathname: string) {
  const match = pathname.match(/^\/(?:asset|terminal)\/([^/?#]+)/i);
  if (!match?.[1]) return null;
  const value = normalizeAssetSymbol(decodeURIComponent(match[1]));
  return allowed.has(value) ? value : null;
}

export function ActiveAssetProvider({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // SSR and initial hydration share the same value; browser preference is
  // restored after mount so there is no stale markup/hydration mismatch.
  const [symbol, setSymbolState] = useState(DEFAULT_SYMBOL);

  useEffect(() => {
    const pathSymbol = symbolFromPath(pathname);
    setSymbolState(pathSymbol ?? storedSymbol());
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const value = normalizeAssetSymbol(event.newValue ?? "");
      if (allowed.has(value)) setSymbolState(value);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  // Read the browser storage exactly once on mount, not on every route change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setSymbol = useCallback((next: string) => {
    const normalized = normalizeAssetSymbol(next);
    if (!allowed.has(normalized)) return;
    setSymbolState(normalized);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, normalized);
    }
  }, []);

  useEffect(() => {
    // Route identity wins only when navigation changes. When a user selects
    // a new symbol inside /asset or /terminal, don't snap it back to the old
    // URL in the render before the router finishes navigation.
    const routeSymbol = symbolFromPath(pathname);
    if (routeSymbol) setSymbol(routeSymbol);
  }, [pathname, setSymbol]);

  const value = useMemo(
    () => ({ symbol, symbols: [...DECISION_SYMBOLS], setSymbol }),
    [symbol, setSymbol],
  );

  return <ActiveAssetContext.Provider value={value}>{children}</ActiveAssetContext.Provider>;
}

export function useActiveAsset() {
  const value = useContext(ActiveAssetContext);
  if (!value) throw new Error("useActiveAsset must be used inside ActiveAssetProvider");
  return value;
}
