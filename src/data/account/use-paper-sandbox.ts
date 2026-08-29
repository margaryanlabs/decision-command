import { useCallback, useEffect, useState } from "react";

export type PaperSandbox = {
  equityUsd: number;
  createdAt: number;
  mode: "PAPER_LOCAL";
};

const KEY = "veto.paperPortfolio.v1";

function read(): PaperSandbox | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PaperSandbox;
    if (parsed.mode !== "PAPER_LOCAL" || !Number.isFinite(parsed.equityUsd) || parsed.equityUsd <= 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function usePaperSandbox() {
  const [sandbox, setSandbox] = useState<PaperSandbox | null>(null);
  useEffect(() => setSandbox(read()), []);
  const create = useCallback((equityUsd: number) => {
    const next: PaperSandbox = { equityUsd: Math.max(100, Math.round(equityUsd)), createdAt: Date.now(), mode: "PAPER_LOCAL" };
    window.localStorage.setItem(KEY, JSON.stringify(next));
    setSandbox(next);
    return next;
  }, []);
  const reset = useCallback(() => {
    window.localStorage.removeItem(KEY);
    setSandbox(null);
  }, []);
  return { sandbox, create, reset };
}
