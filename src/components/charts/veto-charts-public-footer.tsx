import { useRouterState } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
import { VetoLanguageSwitcher } from "@/components/charts/veto-language-switcher";

const destinations = [
  ["/pricing", "chartNavPricing"],
  ["/onboarding", "chartFooterQuickStart"],
  ["/support", "chartNavHelp"],
  ["/faq", "chartFooterFAQ"],
  ["/community", "chartNavCommunity"],
  ["/system-status", "chartFooterStatus"],
  ["/privacy", "chartFooterPrivacy"],
  ["/terms", "chartFooterTerms"],
  ["/risk-disclosure", "chartFooterRisk"],
] as const;

export function VetoChartsPublicFooter() {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const { locale, t } = useI18n();
  return <footer className="vc-public-directory">
    <div>
      <nav aria-label={t("chartFooterDirectory")}>
        {destinations.map(([path, key]) =>
          <a key={path} href={localizedPublicHref(path, locale)}
            aria-current={path === pathname ? "page" : undefined}>{t(key)}</a>)}
      </nav>
      <div className="vc-public-directory__language">
        <VetoLanguageSwitcher mode="compact" />
      </div>
    </div>
  </footer>;
}
