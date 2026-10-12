import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export type VetoAppearance = "dark" | "light";
export const VETO_APPEARANCE_STORAGE_KEY = "veto-intelligence-appearance";

export function readVetoAppearance(): VetoAppearance {
  if (typeof window === "undefined") return "dark";
  try {
    return window.localStorage.getItem(VETO_APPEARANCE_STORAGE_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function applyVetoAppearance(value: VetoAppearance) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset["vetoAppearance"] = value;
  document.documentElement.style.colorScheme = value;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  themeColor?.setAttribute("content", value === "light" ? "#f5f7fb" : "#07090b");
}

export function VetoAppearanceToggle() {
  const { locale } = useI18n();
  const [theme, setTheme] = useState<VetoAppearance>("dark");
  const ru = locale === "ru";
  useEffect(() => {
    const current = readVetoAppearance();
    setTheme(current);
    applyVetoAppearance(current);
    const onStorage = (event: StorageEvent) => {
      if (event.key === VETO_APPEARANCE_STORAGE_KEY || event.key === null) {
        const next = readVetoAppearance();
        setTheme(next);
        applyVetoAppearance(next);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = () => {
    const next: VetoAppearance = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyVetoAppearance(next);
    try {
      window.localStorage.setItem(VETO_APPEARANCE_STORAGE_KEY, next);
    } catch {
      // Private browsing may disable storage; theme still works for this visit.
    }
  };

  const label = theme === "dark"
    ? (ru ? "Включить светлую тему" : "Switch to light theme")
    : (ru ? "Включить тёмную тему" : "Switch to dark theme");
  return (
    <button
      type="button"
      className="veto-appearance-toggle"
      onClick={toggle}
      aria-label={label}
      aria-pressed={theme === "light"}
      title={label}
      data-appearance={theme}
    >
      {theme === "dark" ? <Sun className="size-[18px]" aria-hidden="true" /> : <Moon className="size-[18px]" aria-hidden="true" />}
      <span>{theme === "dark" ? (ru ? "Светлая" : "Light") : (ru ? "Тёмная" : "Dark")}</span>
    </button>
  );
}
