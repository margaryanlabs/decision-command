import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { VetoCommandMini } from "@/components/mini/veto-command-mini";
import "@/components/mini/veto-command-mini.css";
import "@/components/mini/veto-visual-2026.css";
import "@/components/mini/veto-mini-responsive.css";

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
      { title: "VETO Intelligence — Telegram Mini App" },
      { name: "description", content: "VETO Intelligence: market observations, Auto Chart, source-grounded AI, EYE and read-only agent controls." },
      { name: "theme-color", content: "#090a0e" },
    ],
  }),
  component: TelegramCommand,
});

type NativeTelegramBackButton = {
  show?: () => void; hide?: () => void;
  onClick?: (callback: () => void) => void;
  offClick?: (callback: () => void) => void;
};
type NativeTelegram = {
  ready?: () => void; expand?: () => void;
  BackButton?: NativeTelegramBackButton;
};
declare global {
  interface Window {
    Telegram?: { WebApp?: NativeTelegram };
  }
}
function TelegramCommand() {
  useEffect(() => {
    // Telegram SDK is shared for the lifetime of the SPA. A route remount
    // (including React StrictMode) must not remove a still-loading script.
    // No initDataUnsafe, account identity or permission is trusted here.
    const initialize = () => {
      window.Telegram?.WebApp?.ready?.();
      window.Telegram?.WebApp?.expand?.();
      window.dispatchEvent(new Event("veto:telegram-sdk-ready"));
    };
    if (window.Telegram?.WebApp) {
      initialize();
      return;
    }
    let script = document.querySelector<HTMLScriptElement>('script[data-veto-telegram-sdk="1"]');
    if (!script) {
      script = document.createElement("script");
      script.src = "https://telegram.org/js/telegram-web-app.js";
      script.async = true;
      script.dataset["vetoTelegramSdk"] = "1";
      document.head.appendChild(script);
    }
    script.addEventListener("load", initialize);
    // The public read-only shell remains usable if the Telegram SDK fails.
    return () => script?.removeEventListener("load", initialize);
  }, []);
  return <VetoCommandMini surface="TELEGRAM" />;
}
