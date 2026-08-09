import { useCallback, useEffect, useState } from "react";
import { fetchHyperliquidAccount, isHyperliquidAddress, type HyperliquidAccountSnapshot } from "./hyperliquid-account";

const STORAGE_KEY = "moneyset.hyperliquid.readonly.address";

export function useHyperliquidAccount() {
  const [address, setAddressState] = useState("");
  const [snapshot, setSnapshot] = useState<HyperliquidAccountSnapshot | null>(null);
  const [status, setStatus] = useState<"IDLE" | "LOADING" | "LIVE" | "ERROR">("IDLE");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(STORAGE_KEY) ?? "";
    if (isHyperliquidAddress(saved)) setAddressState(saved);
  }, []);

  const refresh = useCallback(async (target = address) => {
    if (!isHyperliquidAddress(target)) {
      setStatus("ERROR");
      setError("Enter a valid 0x address (42 characters). Never paste a private key.");
      return;
    }
    setStatus("LOADING");
    setError(null);
    try {
      const next = await fetchHyperliquidAccount(target);
      setSnapshot(next);
      setStatus("LIVE");
      if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, target);
    } catch (cause) {
      setStatus("ERROR");
      setError(cause instanceof Error ? cause.message : "Unable to load account");
    }
  }, [address]);

  useEffect(() => {
    if (!isHyperliquidAddress(address)) return;
    void refresh(address);
    const timer = window.setInterval(() => void refresh(address), 15_000);
    return () => window.clearInterval(timer);
  }, [address, refresh]);

  const setAddress = (value: string) => {
    const next = value.trim();
    setAddressState(next);
    setSnapshot(null);
    setError(null);
    setStatus("IDLE");
  };

  const disconnect = () => {
    setAddressState("");
    setSnapshot(null);
    setError(null);
    setStatus("IDLE");
    if (typeof window !== "undefined") window.localStorage.removeItem(STORAGE_KEY);
  };

  return { address, setAddress, disconnect, refresh, snapshot, status, error, valid: isHyperliquidAddress(address) };
}
