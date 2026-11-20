import { useRouterState } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";

const destinations = [
  ["/pricing", "Plans", "Тарифы"], ["/onboarding", "Quick start", "Быстрый старт"],
  ["/support", "Help Center", "Центр помощи"], ["/faq", "FAQ", "Частые вопросы"],
  ["/community", "Community", "Сообщество"], ["/system-status", "System status", "Состояние сервиса"],
  ["/privacy", "Privacy", "Конфиденциальность"], ["/terms", "Terms", "Условия"],
  ["/risk-disclosure", "Risk disclosure", "Раскрытие рисков"],
] as const;

export function VetoChartsPublicFooter() {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const { locale } = useI18n();
  const ru = locale === "ru";
  return <footer className="vc-public-directory">
    <div>
      <nav aria-label={ru ? "Помощь и информация о платформе" : "Help and platform information"}>
        {destinations.map(([path, en, russian]) =>
          <a key={path} href={localizedPublicHref(path, ru ? "ru" : "en")}
            aria-current={path === pathname ? "page" : undefined}>{ru ? russian : en}</a>)}
      </nav>
      <a className="vc-public-directory__language" href={localizedPublicHref(pathname, ru ? "en" : "ru")}
        hrefLang={ru ? "en" : "ru"} lang={ru ? "en" : "ru"}>{ru ? "English" : "Русский"}</a>
    </div>
  </footer>;
}
