import { useEffect, useState } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { chartsProductSite, publicLocale } from "./veto-charts-public-seo";

export type AcademyLanguage = "ru" | "en" | "hy";
const STORAGE_KEY = "veto-academy-language";

export const ACADEMY_LANGUAGES: readonly { code: AcademyLanguage; label: string }[] = [
  { code: "ru", label: "RU · Русский" },
  { code: "en", label: "EN · English" },
  { code: "hy", label: "HY · Հայերեն" },
];

export function useAcademyLanguage() {
  const [stored, setLanguage] = useState<AcademyLanguage>("ru");
  const router = useRouter();
  const urlLanguage = useRouterState({ select: ({ location }) => publicLocale(location.pathname, location.search.lang) });
  const language = chartsProductSite ? urlLanguage : stored;
  useEffect(() => {
    try {
      const value = window.localStorage.getItem(STORAGE_KEY);
      if (value === "ru" || value === "en" || value === "hy") setLanguage(value);
    } catch { /* Private browsing can block storage. */ }
  }, []);

  const changeLanguage = (next: AcademyLanguage) => {
    if (chartsProductSite) {
      const location = router.history.location;
      const params = new URLSearchParams(location.search);
      if (next === "en") params.delete("lang");
      else params.set("lang", next);
      const search = params.toString();
      router.history.replace(location.pathname + (search ? "?" + search : "") + location.hash, location.state);
    } else setLanguage(next);
    try { window.localStorage.setItem(STORAGE_KEY, next); } catch { /* Optional persistence. */ }
  };
  return { language, changeLanguage };
}
