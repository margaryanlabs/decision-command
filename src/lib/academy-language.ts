import { useEffect, useState } from "react";

export type AcademyLanguage = "ru" | "en" | "hy";
const STORAGE_KEY = "veto-academy-language";

export const ACADEMY_LANGUAGES: readonly { code: AcademyLanguage; label: string }[] = [
  { code: "ru", label: "RU · Русский" },
  { code: "en", label: "EN · English" },
  { code: "hy", label: "HY · Հայերեն" },
];

export function useAcademyLanguage() {
  const [language, setLanguage] = useState<AcademyLanguage>("ru");
  useEffect(() => {
    try {
      const value = window.localStorage.getItem(STORAGE_KEY);
      if (value === "ru" || value === "en" || value === "hy") setLanguage(value);
    } catch { /* Private browsing can block storage. */ }
  }, []);

  const changeLanguage = (next: AcademyLanguage) => {
    setLanguage(next);
    try { window.localStorage.setItem(STORAGE_KEY, next); } catch { /* Optional persistence. */ }
  };
  return { language, changeLanguage };
}
