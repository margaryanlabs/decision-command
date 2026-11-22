import { ChevronDown, Globe2 } from "lucide-react";
import { LOCALE_OPTIONS, type Locale, useI18n } from "@/lib/i18n";
import "./veto-language-switcher.css";

type Props = {
  mode?: "compact" | "full";
  disabled?: boolean;
  onLocaleChange?: (locale: Locale) => void;
};

/** One accessible, compact language control for the product header and account. */
export function VetoLanguageSwitcher({ mode = "compact", disabled = false, onLocaleChange }: Props) {
  const { locale, setLocale, t } = useI18n();
  const selected = LOCALE_OPTIONS.find(option => option.code === locale);
  return (
    <label className={`vc-lang vc-lang--${mode}`} title={selected?.label ?? t("language")}>
      <Globe2 size={16} aria-hidden="true" />
      <span className="vc-lang__current" aria-hidden="true">{mode === "full" ? selected?.label : selected?.short}</span>
      <ChevronDown size={13} aria-hidden="true" />
      <select
        aria-label={t("language")}
        value={locale}
        disabled={disabled}
        onChange={event => {
          const next = event.currentTarget.value as Locale;
          if (next !== locale) (onLocaleChange ?? setLocale)(next);
        }}
      >
        {LOCALE_OPTIONS.map(option => (
          <option value={option.code} key={option.code} lang={option.code} dir={option.code === "ar" ? "rtl" : "ltr"}>
            {option.label} · {option.short}
          </option>
        ))}
      </select>
    </label>
  );
}
