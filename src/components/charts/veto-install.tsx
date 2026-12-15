import { createPortal } from "react-dom";
import { useState, useEffect } from "react";

export function VetoInstall({ ru }: { ru: boolean }) {
  const [state, set] = useState<"pending" | "available" | "waiting" | "unavailable">("pending");
  const [offline, disconnected] = useState(false);
  useEffect(() => {
    const sync = () => disconnected(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    let disposed = false,
      registration: ServiceWorkerRegistration | undefined;
    const observe = () => {
      if (!disposed) set(registration?.waiting ? "waiting" : "available");
    };
    const update = () => registration?.installing?.addEventListener("statechange", observe);
    if ("serviceWorker" in navigator && window.isSecureContext) {
      void navigator.serviceWorker
        .register("/veto-sw.js", { scope: "/", updateViaCache: "none" })
        .then((r) => {
          if (disposed) return;
          registration = r;
          observe();
          update();
          r.addEventListener("updatefound", update);
        })
        .catch(() => {
          if (!disposed) set("unavailable");
        });
    } else set("unavailable");
    return () => {
      disposed = true;
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      registration?.removeEventListener("updatefound", update);
    };
  }, []);
  return (
    <>
      {offline &&
        createPortal(
          <div role="alert" className="vi-offline">
            {ru
              ? "Нет сети · данные на экране могут устареть"
              : "Offline · displayed market data may be stale"}
          </div>,
          document.body,
        )}
      <details className="vi-install">
        <summary>{ru ? "Установка VETO" : "Install VETO"}</summary>
        {offline && <p role="status">{ru ? "Нет сети" : "Offline"}</p>}
        {state === "waiting" && (
          <p>
            {ru
              ? "Для обновления сохраните работу и закройте все окна VETO."
              : "Save your work and close all VETO windows to apply the update."}
          </p>
        )}
        <p>
          {ru
            ? "В Chrome и Edge откройте меню и выберите установку приложения. На iPhone в Safari нажмите «Поделиться», затем «На экран Домой»."
            : "In Chrome or Edge, choose Install app from the menu. On iPhone, use Safari → Share → Add to Home Screen."}
        </p>
        <p>
          {state === "unavailable"
            ? ru
              ? "Автономный режим недоступен."
              : "Offline mode unavailable."
            : ru
              ? "Для графика и личных данных требуется сеть."
              : "Charts and private data require a connection."}
        </p>
      </details>
    </>
  );
}
