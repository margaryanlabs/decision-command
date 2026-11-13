import { useEffect, useState } from "react";
import { useI18n } from "./i18n";

export type AcademyLanguage = "ru" | "en" | "hy";
const STORAGE_KEY = "veto-academy-language";

export const ACADEMY_LANGUAGES: readonly { code: AcademyLanguage; label: string }[] = [
  { code: "ru", label: "RU · Русский" },
  { code: "en", label: "EN · English" },
  { code: "hy", label: "HY · Հայերեն" },
];

export function useAcademyLanguage() {
  const { locale, setLocale } = useI18n();
  const [armenian, setArmenian] = useState(false);
  const language: AcademyLanguage = armenian ? "hy" : locale === "ru" ? "ru" : "en";
  useEffect(() => {
    try {
      setArmenian(window.localStorage.getItem(STORAGE_KEY) === "hy");
    } catch { /* Private browsing can block storage. */ }
  }, []);

  const changeLanguage = (next: AcademyLanguage) => {
    setArmenian(next === "hy");
    if (next !== "hy") setLocale(next);
    try {
      if (next === "hy") window.localStorage.setItem(STORAGE_KEY, next);
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch { /* Optional persistence. */ }
  };
  return { language, changeLanguage };
}
