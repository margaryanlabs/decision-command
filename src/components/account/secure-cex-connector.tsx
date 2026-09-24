import { useState } from "react";
import { KeyRound, RefreshCw, ShieldCheck, Unplug } from "lucide-react";
import {
  invokeSecureExchangeVault,
  type SecureCexVenue,
  type VaultAction,
} from "@/data/account/secure-exchange-vault";

type Props = {
  venue: SecureCexVenue;
  authenticated: boolean;
  connected: boolean;
  ru: boolean;
  onUpdated: () => void;
};

const messageFor = (code: string, ru: boolean) => {
  const messages: Record<string, [string, string]> = {
    AUTH_REQUIRED: ["Войдите, чтобы подключить личный источник.", "Sign in to connect a personal source."],
    INVALID_REQUEST: ["Нужны оба значения ключа.", "Both key values are required."],
    INVALID_OR_UNAVAILABLE: ["Биржа не подтвердила ключ. Проверьте ключ и доступность API.", "The venue could not verify this key. Check the key and API availability."],
    PERMISSION_REJECTED: ["Ключ отклонён: VETO принимает только строго read-only доступ без торговли и вывода.", "Key rejected: VETO accepts strictly read-only access with no trading or withdrawals."],
    ACTIVE_CONNECTION_EXISTS: ["Для этой площадки уже есть ключ. Используйте ротацию.", "This venue already has a key. Use rotation instead."],
    NO_ACTIVE_CONNECTION: ["Активное подключение не найдено.", "No active connection was found."],
    VAULT_UNAVAILABLE: ["Защищённое хранилище временно недоступно. Ключ не был принят.", "The secure vault is temporarily unavailable. The key was not accepted."],
  };
  return messages[code]?.[ru ? 0 : 1] ?? (ru ? "Подключение не удалось подтвердить. Ключ не был принят." : "Connection could not be verified. The key was not accepted.");
};

export function SecureCexConnector({ venue, authenticated, connected, ru, onUpdated }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [busy, setBusy] = useState<VaultAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const label = venue === "binance" ? "Binance" : "Bybit";

  const run = async (action: VaultAction) => {
    if (!authenticated) {
      setNotice(messageFor("AUTH_REQUIRED", ru));
      return;
    }
    setBusy(action);
    setNotice(null);
    try {
      await invokeSecureExchangeVault(
        action,
        venue,
        action === "connect" || action === "rotate" ? { apiKey, apiSecret } : undefined,
      );
      setApiKey("");
      setApiSecret("");
      setExpanded(false);
      setNotice(
        action === "disconnect" || action === "revoke"
          ? (ru ? "Подключение отключено, зашифрованный секрет удалён." : "Connection removed and the encrypted secret was deleted.")
          : action === "refresh" || action === "verify"
            ? (ru ? "Read-only права подтверждены заново." : "Read-only permissions were confirmed again.")
            : (ru ? "Read-only источник подтверждён и сохранён в защищённом vault." : "The read-only source was verified and saved in the secure vault."),
      );
      onUpdated();
    } catch (error) {
      setApiKey("");
      setApiSecret("");
      setNotice(messageFor(error instanceof Error ? error.message : "VAULT_UNAVAILABLE", ru));
    } finally {
      setBusy(null);
    }
  };

  if (!authenticated) {
    return (
      <div className="mt-4 rounded-xl border border-white/[.07] bg-white/[.02] px-3 py-2.5 text-center text-[10px] leading-4 text-muted-foreground">
        {ru ? "Войдите, чтобы подключить read-only источник." : "Sign in to connect a read-only source."}
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-2">
      {connected ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void run("refresh")}
            disabled={busy !== null}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-primary/20 bg-primary/[.06] px-2 py-2.5 text-[10px] font-semibold text-primary disabled:opacity-50"
          >
            <RefreshCw className={busy === "refresh" ? "size-3 animate-spin" : "size-3"} />
            {ru ? "Проверить" : "Verify"}
          </button>
          <button
            type="button"
            onClick={() => void run("disconnect")}
            disabled={busy !== null}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-warn/20 bg-warn/[.06] px-2 py-2.5 text-[10px] font-semibold text-warn disabled:opacity-50"
          >
            <Unplug className="size-3" />
            {ru ? "Отключить" : "Disconnect"}
          </button>
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => { setExpanded((value) => !value); setNotice(null); }}
        disabled={busy !== null}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/[.06] px-3 py-2.5 text-xs font-semibold text-primary disabled:opacity-50"
      >
        <KeyRound className="size-3.5" />
        {connected
          ? (expanded ? (ru ? "Закрыть ротацию" : "Close rotation") : (ru ? "Ротировать ключ" : "Rotate key"))
          : (ru ? "Подключить " + label : "Connect " + label)}
      </button>
      {expanded ? (
        <form
          className="space-y-2 rounded-xl border border-white/[.07] bg-black/20 p-3"
          onSubmit={(event) => { event.preventDefault(); void run(connected ? "rotate" : "connect"); }}
        >
          <p className="text-[10px] leading-4 text-muted-foreground">
            {ru
              ? "Ключ передаётся только в защищённый серверный endpoint, проверяется на read-only права, шифруется Vault и никогда не возвращается в браузер."
              : "The key is sent only to a secure server endpoint, checked for read-only permissions, encrypted by Vault and never returned to the browser."}
          </p>
          <input
            aria-label={label + " API key"}
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={label + " API key"}
            className="w-full rounded-lg border border-white/[.1] bg-background px-2.5 py-2 text-xs outline-none focus:border-primary/50"
          />
          <input
            aria-label={label + " API secret"}
            type="password"
            autoComplete="off"
            value={apiSecret}
            onChange={(event) => setApiSecret(event.target.value)}
            placeholder={label + " API secret"}
            className="w-full rounded-lg border border-white/[.1] bg-background px-2.5 py-2 text-xs outline-none focus:border-primary/50"
          />
          <button
            type="submit"
            disabled={busy !== null || !apiKey.trim() || !apiSecret.trim()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            <ShieldCheck className="size-3.5" />
            {busy ? (ru ? "Проверяем права…" : "Verifying permissions…") : (ru ? "Проверить и сохранить" : "Verify and secure")}
          </button>
        </form>
      ) : null}
      {notice ? <p className="rounded-lg bg-white/[.035] px-2.5 py-2 text-[10px] leading-4 text-muted-foreground">{notice}</p> : null}
    </div>
  );
}
