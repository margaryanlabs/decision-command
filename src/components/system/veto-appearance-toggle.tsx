import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export type VetoAppearance = "dark" | "light";
export const VETO_APPEARANCE_STORAGE_KEY = "veto-intelligence-appearance";

export function readVetoAppearance(): VetoAppearance {
  if (typeof window === "undefined") return "dark";
  try {
    const pref=window.localStorage.getItem(VETO_APPEARANCE_STORAGE_KEY);
    return pref==="light" || (pref==="system" && window.matchMedia("(prefers-color-scheme: light)").matches) ? "light":"dark";
  } catch {
    return "dark";
  }
}

export function applyVetoAppearance(value: VetoAppearance) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset["vetoAppearance"] = value;
  document.documentElement.style.colorScheme = value;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  themeColor?.setAttribute("content", value === "light" ? "#ffffff" : "#050505");
  if (typeof window !== "undefined")
    window.dispatchEvent(new CustomEvent<VetoAppearance>("veto:appearance-change", {detail:value}));
}

/** One source of truth for Chart, Academy, Community, billing and account themes. */
export function setVetoAppearancePreference(value: VetoAppearance|"system") {
  const resolved=value==="system" ? (typeof window!=="undefined" && window.matchMedia("(prefers-color-scheme: light)").matches ? "light":"dark") : value;
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(VETO_APPEARANCE_STORAGE_KEY,value); }
  catch { /* Still apply the theme in private browsing. */ }
  applyVetoAppearance(resolved);
}

export function VetoAppearanceToggle() {
  const { locale } = useI18n();
  const [theme, setTheme] = useState<VetoAppearance>("dark");
  const ru = locale === "ru";
  useEffect(() => {
    const system=window.matchMedia("(prefers-color-scheme: light)");
    const follow=()=>{
      try { if(window.localStorage.getItem(VETO_APPEARANCE_STORAGE_KEY)==="system") applyVetoAppearance(readVetoAppearance()); } catch { /* private browsing */ }
    };
    system.addEventListener("change",follow);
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
    const onAppearance = (event: Event) => {
      setTheme((event as CustomEvent<VetoAppearance>).detail === "light" ? "light" : "dark");
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("veto:appearance-change", onAppearance);
    return () => {
      system.removeEventListener("change",follow);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("veto:appearance-change", onAppearance);
    };
  }, []);

  const toggle = () => {
    const next: VetoAppearance = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setVetoAppearancePreference(next);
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
