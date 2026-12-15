import { isLocale, type Locale } from "@/lib/i18n";
export const VETO_ORIGIN = "https://vetointelligence.com";
export const chartsProductSite = import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true";

type Translation = readonly [title: string, description: string];
type PublicPage = {
  en: Translation;
  ru: Translation;
  schema?: "WebApplication" | "Book" | "LearningResource";
};

// Only public, self-contained routes belong here. Query-driven workspaces and
// account destinations stay out even when they share a pathname with a public page.
export const PUBLIC_CHARTS_PAGES = {
  "/": {
    en: ["VETO | The Financial Intelligence Operating System", "See beyond price. Explore VETO Terminal, research with VETO AI, connect global events in ATLAS and test strategies with HELIX Private."],
    ru: ["VETO Intelligence | Система финансового анализа", "Изучайте графики в VETO Terminal, проверяйте гипотезы с VETO AI, следите за событиями в ATLAS и исследуйте стратегии в HELIX Private."],
  },
  "/veto-charts": {
    en: ["Crypto Charting & Market Analysis | VETO Charts", "Open the VETO terminal for crypto charts, market structure, multi-timeframe context, price levels and research evidence."],
    ru: ["Графики криптовалют и анализ рынка | VETO Charts", "Откройте терминал VETO с графиками криптовалют, структурой рынка, ценовыми уровнями и контекстом разных таймфреймов."],
    schema: "WebApplication",
  },
  "/charts-bots": {
    en: ["VETO Bots | Trading Automation & Strategy Research", "Explore VETO Bots trading automation, risk controls, exchange connectivity and strategy research. Live order capabilities depend on verified venue permissions; testing uses virtual capital."],
    ru: ["VETO Bots | Автоматизация торговли и анализ стратегий", "VETO Bots: автоматизация торговли, контроль риска, подключение бирж и исследование стратегий. LIVE зависит от подтверждённых разрешений; тестирование использует виртуальный капитал."],
  },
  "/helix-private": {
    en: ["HELIX Private | Intelligent Trading & Risk Control", "Explore HELIX Private research, automated trading controls, exchange readiness, risk mandates and decision history. Live execution status is verified per connection."],
    ru: ["HELIX Private | Интеллектуальная торговля и контроль риска", "HELIX Private: аналитический движок, управление автоматизированной торговлей, контроль риска, биржевые подключения и история решений. Статус LIVE проверяется для каждого подключения."],
  },
  "/eye-lite": {
    en: ["Global Observation & Market Context | VETO ATLAS", "Explore source-timed publications, market observations and evidence-backed research connections."],
    ru: ["Глобальные наблюдения и контекст рынка | VETO ATLAS", "Изучайте публикации с указанием времени источника, рыночные наблюдения и исследовательские связи."],
  },
  "/academy": {
    en: ["Trading, Finance & Risk Education | VETO Academy", "Study finance, crypto markets, trading risk and research methods with the VETO book, lessons and interactive labs."],
    ru: ["Обучение трейдингу, финансам и рискам | VETO Academy", "Изучайте финансы, крипторынки, торговые риски и методы анализа с книгой, уроками и лабораториями VETO."],
  },
  "/academy/book": {
    en: ["Real Trading: Finance Without Illusions | VETO Academy", "Read the VETO Academy book on finance, crypto, risk, trading psychology and strategy research. Chapters are available as public drafts."],
    ru: ["Книга «Финансы без розовых очков» | VETO Academy", "Читайте открытые главы книги VETO о финансах, криптовалютах, риске, психологии трейдинга и исследовании стратегий."],
    schema: "Book",
  },
  "/academy/foundation": {
    en: ["Foundation Course: Finance & Trading Risk | VETO Academy", "Work through nine introductory study units on money, crypto and trading risk with sources, labs and knowledge checks."],
    ru: ["Базовый курс по финансам и торговым рискам | VETO Academy", "Пройдите девять учебных блоков о деньгах, криптовалютах и торговых рисках с источниками, практикой и проверками знаний."],
    schema: "LearningResource",
  },
  "/academy/professional": {
    en: ["Trading Execution & Perpetuals Casebook | VETO Academy", "Work through three educational case studies on execution costs, perpetual contracts and trading strategy research."],
    ru: ["Учебные кейсы по исполнению и фьючерсам | VETO Academy", "Разберите три учебных кейса об издержках исполнения, бессрочных фьючерсах и исследовании торговых стратегий."],
    schema: "LearningResource",
  },
  "/academy/quantitative": {
    en: ["Volatility Regime Evidence Lab | VETO Academy", "Learn how to test volatility regimes using historical-only inputs, chronological holdouts and explicit estimation limits."],
    ru: ["Лаборатория режимов волатильности | VETO Academy", "Научитесь проверять режимы волатильности на исторических данных и отложенной выборке с учётом ограничений оценки."],
    schema: "LearningResource",
  },
  "/academy/discovery": {
    en: ["Model Discovery & Holdout Testing | VETO Academy", "Study a documented model comparison with training-only selection, chronological holdouts and published negative findings."],
    ru: ["Отбор моделей и отложенная выборка | VETO Academy", "Изучите сравнение моделей с отбором на обучающих данных, хронологической проверкой и опубликованными отрицательными результатами."],
    schema: "LearningResource",
  },
  "/academy/evidence": {
    en: ["Research Reproducibility Lab | VETO Academy", "Recompute documented research results in your browser using local data and compare them against the stated methodology."],
    ru: ["Лаборатория воспроизводимости исследований | VETO Academy", "Пересчитайте результаты исследования в браузере на локальных данных и сопоставьте их с опубликованной методикой."],
    schema: "LearningResource",
  },
  "/academy/falsification": {
    en: ["Model Falsification & Sensitivity Lab | VETO Academy", "Learn how model results respond to changes in out-of-sample prices and evaluate their sensitivity against a fixed baseline."],
    ru: ["Проверка устойчивости модели | VETO Academy", "Оцените, как результаты модели реагируют на изменения цен на отложенной выборке, и сравните их с фиксированным исходным сценарием."],
    schema: "LearningResource",
  },
  "/pricing": {
    en: ["Plans & Membership | VETO Charts", "Compare VETO Charts Free, Plus and Pro, see feature availability, and review HELIX Private as a separate membership."],
    ru: ["Тарифы и подписки | VETO Charts", "Сравните Free, Plus и Pro, проверьте доступность функций и ознакомьтесь с отдельной подпиской HELIX Private."],
  },
  "/support": {
    en: ["Help Center & Product Documentation | VETO Assist", "Find product guides for VETO Charts, Paper trading, HELIX and your account, or contact VETO support."],
    ru: ["Центр помощи и документация | VETO Assist", "Найдите инструкции по VETO Charts, Paper, HELIX и личному кабинету или обратитесь в поддержку VETO."],
  },
  "/faq": {
    en: ["Frequently Asked Questions | VETO Charts", "Get answers about VETO market data, charting, Paper and Live modes, membership and customer support."],
    ru: ["Частые вопросы о платформе | VETO Charts", "Ответы на вопросы о данных рынка, графиках, режимах Paper и Live, подписках и поддержке VETO."],
  },
  "/onboarding": {
    en: ["Getting Started with VETO Charts | Quick Start", "Learn how to open a chart, choose a market, inspect research evidence and find the right Paper trading workspace."],
    ru: ["Быстрый старт в терминале | VETO Charts", "Узнайте, как открыть график, выбрать рынок, изучить обоснование сценария и найти нужное пространство Paper."],
  },
  "/community": {
    en: ["Research & Market Ideas | VETO Community", "Explore VETO Community, its discussion guidelines and the format for sharing market hypotheses and research evidence."],
    ru: ["Рыночные идеи и исследования | VETO Community", "Узнайте, как устроено сообщество VETO и как делиться рыночными гипотезами и результатами исследований."],
  },
  "/system-status": {
    en: ["Market Data & System Status | VETO", "Check VETO market source freshness, public pipeline status and recent data incidents."],
    ru: ["Состояние сервиса и рыночных данных | VETO", "Проверьте актуальность рыночных источников, состояние публичного контура данных и сведения об инцидентах."],
  },
  "/privacy": {
    en: ["Privacy Policy | VETO Charts", "Read how VETO Charts handles browser-local data, account features, market requests and optional analytics."],
    ru: ["Политика конфиденциальности | VETO Charts", "Узнайте, как VETO Charts обрабатывает данные аккаунта, настройки браузера, рыночные запросы и необязательную аналитику."],
  },
  "/terms": {
    en: ["Terms of Use | VETO Charts", "Review the terms for using VETO Charts, its research tools, market data and public product features."],
    ru: ["Условия использования | VETO Charts", "Прочитайте условия использования VETO Charts, исследовательских инструментов, рыночных данных и открытых функций."],
  },
  "/billing-policy": {
    en: ["Billing and Cancellation Policy | VETO Charts", "Read how VETO Charts and HELIX invoices, activation, manual renewal and cancellation work."],
    ru: ["Оплата и отмена подписки | VETO Charts", "Узнайте, как работают счета, активация, ручное продление и отмена подписки VETO Charts и HELIX."],
  },
  "/refund-policy": {
    en: ["Refund and Payment Support Policy | VETO Charts", "Find out how to report duplicate payments, transfer issues or missing access and request a refund review."],
    ru: ["Возвраты и поддержка по оплате | VETO Charts", "Узнайте, как сообщить о повторном или ошибочном переводе, отсутствии доступа и запросить рассмотрение возврата."],
  },
  "/risk-disclosure": {
    en: ["Trading & Financial Risk Disclosure | VETO Charts", "Review the risks of trading digital assets and derivatives, plus limitations of simulations, market data and research."],
    ru: ["Раскрытие финансовых и торговых рисков | VETO Charts", "Ознакомьтесь с рисками торговли цифровыми активами и деривативами, ограничениями симуляций, данных и исследований."],
  },
} as const satisfies Record<string, PublicPage>;

export type PublicLocale = "en" | "ru";
export type ChartsUrlLocale = Locale | "hy";
type PublicPath = keyof typeof PUBLIC_CHARTS_PAGES;

export function normalizePath(pathname: string) {
  return pathname.replace(/\/+$/, "") || "/";
}

export function publicPage(pathname: string): PublicPage | undefined {
  const path = normalizePath(pathname);
  return Object.hasOwn(PUBLIC_CHARTS_PAGES, path) ? PUBLIC_CHARTS_PAGES[path as PublicPath] : undefined;
}

export function parseChartsLocale(locale: unknown): ChartsUrlLocale | undefined {
  return typeof locale === "string" && isLocale(locale) ? locale : locale === "hy" ? "hy" : undefined;
}

export function publicLocale(pathname: string, lang: unknown): PublicLocale | "hy" {
  if (lang === "hy" && (pathname === "/academy" || pathname.startsWith("/academy/"))) return "hy";
  return lang === "ru" ? "ru" : "en";
}

export function localizedPublicHref(href: string, locale: ChartsUrlLocale) {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const url = new URL(href, VETO_ORIGIN);
  if (!publicPage(url.pathname)) return href;
  const language = locale === "hy" ? publicLocale(url.pathname, locale) : locale;
  if (language === "en") url.searchParams.delete("lang");
  else url.searchParams.set("lang", language);
  return url.pathname + url.search + url.hash;
}

export function isPrivatePublicVariant(pathname: string, search: { get(name: string): unknown }) {
  const path = normalizePath(pathname);
  if (publicLocale(path, search.get("lang")) === "hy") return true;
  if (path === "/support") return ["requests", "queue"].includes(String(search.get("view")));
  if (path === "/helix-private" || path === "/charts-bots") return !!(search.get("view") || search.get("mode") || search.get("engine"));
  if (path === "/community") return search.get("compose") != null;
  return false;
}

export function publicUrl(pathname: string, locale: PublicLocale = "en") {
  return VETO_ORIGIN + localizedPublicHref(normalizePath(pathname), locale);
}

function alternateLinks(pathname: string) {
  return [
    { hrefLang: "en", href: publicUrl(pathname) },
    { hrefLang: "ru", href: publicUrl(pathname, "ru") },
    { hrefLang: "x-default", href: publicUrl(pathname) },
  ];
}

function structuredData(pathname: string, locale: PublicLocale, page: PublicPage) {
  const [name, description] = page[locale];
  const organization = { "@type": "Organization", "@id": VETO_ORIGIN + "/#organization", name: "VETO Intelligence", url: VETO_ORIGIN };
  if (pathname === "/") return {
    "@context": "https://schema.org",
    "@graph": [organization, { "@type": "WebSite", "@id": VETO_ORIGIN + "/#website", name: "VETO Intelligence", url: VETO_ORIGIN, inLanguage: ["en", "ru"], publisher: { "@id": organization["@id"] } }],
  };
  if (!page.schema) return undefined;
  return {
    "@context": "https://schema.org", "@type": page.schema,
    name: page.schema === "WebApplication" ? "VETO Charts" : name,
    description, url: publicUrl(pathname, locale), inLanguage: locale,
    publisher: organization,
    ...(page.schema === "WebApplication" ? { applicationCategory: "FinanceApplication", operatingSystem: "Web" } : {}),
  };
}

export function chartsSeoHead(pathname: string, search: Record<string, unknown>) {
  const path = normalizePath(pathname);
  const page = pathname ? publicPage(path) : undefined;
  const requestedLocale = parseChartsLocale(search["lang"]);
  const locale = publicLocale(path, search["lang"]);
  // Until translated SEO copy exists, do not index an English page as a different language.
  if (requestedLocale && requestedLocale !== "en" && requestedLocale !== "ru" && requestedLocale !== "hy") {
    return { meta: [{ name: "robots", content: "noindex, follow" }] };
  }
  if (!page || locale === "hy" || isPrivatePublicVariant(path, { get: key => search[key] })) {
    return { meta: [{ name: "robots", content: "noindex, nofollow" }] };
  }
  const [title, description] = page[locale];
  const url = publicUrl(path, locale);
  const image = VETO_ORIGIN + (path === "/" ? "/assets/genesis/social.png" : "/assets/veto-charts-social.png");
  const imageAlt = path === "/" ? "VETO Intelligence" : locale === "ru" ? "Логотип VETO Charts" : "VETO Charts wordmark";
  const schema = structuredData(path, locale, page);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:site_name", content: path === "/" ? "VETO Intelligence" : "VETO Charts" },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: locale === "ru" ? "ru_RU" : "en_US" },
      { property: "og:locale:alternate", content: locale === "ru" ? "en_US" : "ru_RU" },
      { property: "og:image", content: image },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: imageAlt },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image:alt", content: imageAlt },
    ],
    links: [
      { rel: "canonical", href: url },
      ...alternateLinks(path).map(link => ({ rel: "alternate", ...link })),
      ...(path === "/" ? [{
        rel: "preload", as: "font", type: "font/woff2", crossOrigin: "anonymous" as const,
        href: `/assets/genesis/manrope-${locale === "ru" ? "cyrillic" : "latin"}.woff2`,
      }] : []),
    ],
    scripts: schema ? [{ type: "application/ld+json", children: JSON.stringify(schema).replace(/</g, "\\u003c") }] : [],
  };
}

export function chartsSitemap() {
  const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const urls = Object.keys(PUBLIC_CHARTS_PAGES).flatMap(pathname => (["en", "ru"] as const).map(locale => {
    const alternates = alternateLinks(pathname).map(({ hrefLang, href }) =>
      `    <xhtml:link rel="alternate" hreflang="${hrefLang}" href="${escape(href)}"/>`).join("\n");
    return `  <url>\n    <loc>${escape(publicUrl(pathname, locale))}</loc>\n${alternates}\n  </url>`;
  }));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
}
