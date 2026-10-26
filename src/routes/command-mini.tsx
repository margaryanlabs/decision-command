import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { VetoCommandMini } from "@/components/mini/veto-command-mini";
import "@/components/mini/veto-command-mini.css";

/**
 * Telegram Mini App surface: public world observations / source-based AI only.
 * The route intentionally does NOT expose non-TON crypto trade signals,
 * portfolio credentials, order submission or subscription checkout.
 *
 * This is a static/public shell; Telegram initData is NEVER trusted as an
 * authenticated identity until it has been validated on the server.
 */
export const Route = createFileRoute("/command-mini")({
  head: () => ({
    meta: [
      { title: "VETO COMMAND — Telegram Edition" },
      { name: "description", content: "VETO COMMAND Telegram: public VETO Eye and source-verified financial intelligence concepts." },
      { name: "theme-color", content: "#08090c" },
    ],
  }),
  component: TelegramCommand,
});

type NativeTelegram = { ready?: () => void; expand?: () => void };
declare global {
  interface Window {
    Telegram?: { WebApp?: NativeTelegram };
  }
}
function TelegramCommand() {
  useEffect(() => {
    // Telegram supplies signed initData via this SDK. We never use or persist
    // initDataUnsafe, and do not grant account/order access in this route.
    const existing = document.querySelector<HTMLScriptElement>('script[data-veto-telegram-sdk="1"]');
    if (existing) {
      window.Telegram?.WebApp?.ready?.();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-web-app.js";
    script.async = true;
    script.dataset["vetoTelegramSdk"] = "1";
    script.onload = () => {
      window.Telegram?.WebApp?.ready?.();
      window.Telegram?.WebApp?.expand?.();
    };
    document.head.appendChild(script);
    return () => { script.onload = null; script.remove(); };
  }, []);
  return <VetoCommandMini surface="TELEGRAM" />;
}
