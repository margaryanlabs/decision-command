import { Link } from "@tanstack/react-router";
import { ArrowRight, Globe2, Menu, Radio, BookOpen, ChartCandlestick, GraduationCap, Bot, Users, CreditCard, UserRound } from "lucide-react";
import "./public-nav-v2.css";
import "./charts-academy-nav.css";
import { Wordmark } from "@/components/shared/logo";
import { VetoAppearanceToggle } from "@/components/system/veto-appearance-toggle";
import { LOCALE_OPTIONS, type Locale, useI18n } from "@/lib/i18n";
import { trackProductEvent } from "@/lib/product-analytics";

type PublicCopy = { why: string; pricing: string; markets: string; agent: string; create: string; language: string };
const PUBLIC_COPY: Record<Locale, PublicCopy> = {
  en: { why: "Why VETO", pricing: "Pricing", markets: "Markets", agent: "VETO Agent", create: "Create My VETO", language: "Language" },
  ru: { why: "Почему VETO", pricing: "Тарифы", markets: "Рынки", agent: "VETO Agent", create: "Создать мой VETO", language: "Язык" },
  es: { why: "Por qué VETO", pricing: "Precios", markets: "Mercados", agent: "VETO Agent", create: "Crear mi VETO", language: "Idioma" },
  de: { why: "Warum VETO", pricing: "Preise", markets: "Märkte", agent: "VETO Agent", create: "Mein VETO erstellen", language: "Sprache" },
  fr: { why: "Pourquoi VETO", pricing: "Tarifs", markets: "Marchés", agent: "VETO Agent", create: "Créer mon VETO", language: "Langue" },
  pt: { why: "Por que VETO", pricing: "Preços", markets: "Mercados", agent: "VETO Agent", create: "Criar meu VETO", language: "Idioma" },
  tr: { why: "Neden VETO", pricing: "Fiyatlar", markets: "Piyasalar", agent: "VETO Agent", create: "VETO'mu oluştur", language: "Dil" },
  ar: { why: "لماذا VETO", pricing: "الأسعار", markets: "الأسواق", agent: "VETO Agent", create: "إنشاء VETO", language: "اللغة" },
  zh: { why: "为什么选择 VETO", pricing: "价格", markets: "市场", agent: "VETO Agent", create: "创建我的 VETO", language: "语言" },
  ja: { why: "VETOとは", pricing: "料金", markets: "市場", agent: "VETO Agent", create: "VETOを作成", language: "言語" },
  ko: { why: "왜 VETO인가", pricing: "요금", markets: "시장", agent: "VETO Agent", create: "내 VETO 만들기", language: "언어" },
  uk: { why: "Чому VETO", pricing: "Тарифи", markets: "Ринки", agent: "VETO Agent", create: "Створити мій VETO", language: "Мова" },
  hi: { why: "VETO क्यों", pricing: "मूल्य", markets: "बाज़ार", agent: "VETO Agent", create: "मेरा VETO बनाएं", language: "भाषा" },
  id: { why: "Mengapa VETO", pricing: "Harga", markets: "Pasar", agent: "VETO Agent", create: "Buat VETO Saya", language: "Bahasa" },
  it: { why: "Perché VETO", pricing: "Prezzi", markets: "Mercati", agent: "VETO Agent", create: "Crea il mio VETO", language: "Lingua" },
  vi: { why: "Vì sao chọn VETO", pricing: "Bảng giá", markets: "Thị trường", agent: "VETO Agent", create: "Tạo VETO của tôi", language: "Ngôn ngữ" },
};

export function PublicNav() {
  const { locale, setLocale } = useI18n();
  const copy = PUBLIC_COPY[locale];
  const ru = locale === "ru";
  const trackNav = (destination: string) => trackProductEvent("cta_click", { source: "public_nav", destination, locale });
  // This is the physically separate Charts static preview, not Intelligence.
  // Prevent broken /app, /auth and /research links while keeping the same
  // education manuscripts and public pages.
  if ((import.meta.env.VITE_CHARTS_REVIEW === "true" ||
      import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true")) {
    return <header className="veto-charts-academy-nav" data-vc-product-nav="true">
      <div className="veto-charts-academy-nav__inner">
        <Link to="/" className="veto-charts-academy-nav__brand" aria-label="VETO Charts">
          <img src="/veto-mark.svg" width={28} height={28} alt="" aria-hidden="true"/>
          <span>VETO<i>.</i><small>CHARTS</small></span>
        </Link>
        <nav className="veto-charts-academy-nav__links" aria-label={ru ? "Разделы VETO Charts" : "VETO Charts sections"}>
          <Link to="/veto-charts" activeProps={{"aria-current":"page"}}><ChartCandlestick size={15}/>{ru?"Графики":"Charts"}</Link>
          <Link to="/eye-lite" activeProps={{"aria-current":"page"}}><Globe2 size={15}/>VETO EYE</Link>
          <a href="/account?view=bots"><Bot size={15}/>Paper Bot</a>
          <Link to="/academy" activeOptions={{exact:true}} activeProps={{"aria-current":"page"}}><GraduationCap size={15}/>{ru?"Академия":"Academy"}</Link>
          <Link to="/community" activeProps={{"aria-current":"page"}}><Users size={15}/>{ru?"Сообщество":"Community"}</Link>
          <Link to="/pricing" activeProps={{"aria-current":"page"}}><CreditCard size={15}/>{ru?"Тарифы":"Pricing"}</Link>
        </nav>
        <Link to="/account" className="veto-charts-academy-nav__account"><UserRound size={15}/><span>{ru?"Кабинет":"Account"}</span></Link>
      </div>
      <nav className="veto-charts-academy-nav__subnav" aria-label={ru?"Обучение и книга":"Academy and book"}>
        <span className="veto-charts-academy-nav__section">VETO / {ru?"ОБУЧЕНИЕ":"LEARNING"}</span>
        <Link to="/academy" activeOptions={{exact:true}} activeProps={{"aria-current":"page"}}>{ru?"Обзор":"Overview"}</Link>
        <Link to="/academy/book" activeProps={{"aria-current":"page"}}><BookOpen size={14}/>{ru?"Книга":"Book"}</Link>
        <Link to="/academy/foundation" activeProps={{"aria-current":"page"}}>{ru?"Основы":"Foundation"}</Link>
        <Link to="/academy/professional" activeProps={{"aria-current":"page"}}>{ru?"Практика":"Professional"}</Link>
        <Link to="/academy/quantitative" activeProps={{"aria-current":"page"}}>{ru?"Квант":"Quantitative"}</Link>
      </nav>
    </header>;
  }
  const primary = [
    { to: "/live", label: "VETO NOW", key: "veto_now" },
    { to: "/markets", label: copy.markets, key: "markets" },
    { to: "/eye", label: "VETO Eye", key: "public_eye" },
    { to: "/app", label: ru ? "Мой VETO" : "My VETO", key: "my_veto" },
    { to: "/research-terminal", label: ru ? "Исследования" : "Research", key: "research_terminal" },
    { to: "/academy", label: ru ? "Академия" : "Academy", key: "academy" },
    { to: "/data", label: ru ? "Данные" : "Data", key: "data_observatory" },
  ] as const;
  const additional = [
    { to: "/risk-check", label: ru ? "Проверить риск сделки" : "Free Risk Check", key: "free_risk_check" },
    { to: "/experience-lab", label: ru ? "Попробовать VETO" : "Try VETO / Experience Lab", key: "experience_lab" },
    { to: "/explore", label: ru ? "Карта VETO" : "Explore VETO", key: "visual_explorer" },
    { to: "/frontier", label: "Financial Frontier", key: "financial_frontier" },
    { to: "/intelligence-wire", label: ru ? "Канал аналитики" : "Intelligence Wire", key: "intelligence_wire" },
    { to: "/forward-paper", label: ru ? "Проверка вперёд" : "Forward Testing", key: "forward_research" },
    { to: "/bot", label: copy.agent, key: "veto_agent" },
    { to: "/proof", label: ru ? "Доказательства" : "Proof", key: "proof_of_intelligence" },
    { to: "/system-status", label: ru ? "Состояние источников" : "Source Status", key: "public_source_health" },
    { to: "/pricing", label: copy.pricing, key: "pricing" },
  ] as const;

  return (
    <header className="veto-public-nav sticky top-0 z-50 border-b border-white/[.07] bg-[#07090b]/95 backdrop-blur-2xl">
      <div className="veto-public-nav__top mx-auto flex h-[68px] max-w-[1600px] min-w-0 items-center justify-between gap-2 px-4 sm:px-8">
        <Link to="/" onClick={() => trackNav("home")} aria-label="VETO home" className="veto-public-nav__brand shrink-0"><Wordmark size="md" /></Link>
        <nav className="veto-public-nav__desktop hidden min-w-0 items-center gap-1 xl:flex" aria-label={ru ? "Основная навигация" : "Main navigation"}>
          {primary.map((item) => (
            <Link key={item.to} to={item.to} onClick={() => trackNav(item.key)} className="veto-public-nav__link">
              {item.to === "/live" ? <Radio aria-hidden="true" className="size-3.5" /> : null}
              {item.label}
            </Link>
          ))}
          <details className="veto-public-nav__more">
            <summary><Menu aria-hidden="true" className="size-4" />{ru ? "Ещё" : "More"}</summary>
            <div className="veto-public-nav__drawer" aria-label={ru ? "Другие разделы" : "Other sections"}>
              {additional.map((item) => <Link key={item.to} to={item.to} onClick={() => trackNav(item.key)}>{item.label}<ArrowRight className="size-3.5" /></Link>)}
            </div>
          </details>
        </nav>
        <div className="veto-public-nav__actions flex min-w-0 items-center gap-2">
          <VetoAppearanceToggle />
          <label className="relative hidden h-10 items-center gap-2 rounded-xl border border-white/[.10] bg-white/[.025] px-3 text-muted-foreground sm:flex">
            <Globe2 aria-hidden="true" className="size-4" />
            <select aria-label={copy.language} value={locale} onChange={(event) => setLocale(event.target.value as Locale)} className="max-w-[120px] cursor-pointer appearance-none bg-transparent pr-3 text-xs font-medium text-foreground outline-none">
              {LOCALE_OPTIONS.map((item) => <option key={item.code} value={item.code} className="bg-[#0b0c0f] text-foreground">{item.flag} {item.label}</option>)}
            </select><span aria-hidden="true" className="pointer-events-none absolute right-2 text-[10px]">⌄</span>
          </label>
          <Link to="/auth" aria-label={copy.create} onClick={() => trackProductEvent("signup_start", { source: "public_nav", locale })} className="veto-public-nav__cta inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-xs font-semibold text-primary-foreground transition hover:-translate-y-px sm:px-4 sm:text-sm">
            <span className="hidden min-[390px]:inline">{copy.create}</span><ArrowRight aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        </div>
      </div>
      <nav className="veto-public-nav__mobile mx-auto flex max-w-[1600px] items-center gap-1 border-t border-white/[.055] px-3 py-2 xl:hidden" aria-label={ru ? "Быстрые разделы" : "Quick navigation"}>
        {primary.slice(0, 3).map((item) => <Link key={item.to} to={item.to} onClick={() => trackNav(item.key)} className="veto-public-nav__quick">{item.label}</Link>)}
        <details className="veto-public-nav__more veto-public-nav__more--mobile">
          <summary><Menu aria-hidden="true" className="size-4" /><span>{ru ? "Ещё" : "More"}</span></summary>
          <div className="veto-public-nav__drawer veto-public-nav__drawer--mobile" aria-label={ru ? "Все разделы" : "All sections"}>
            {[...primary.slice(3), ...additional].map((item) => (
              <Link key={item.to} to={item.to} onClick={() => trackNav(item.key)}>{item.label}<ArrowRight className="size-3.5" /></Link>
            ))}
            <label className="veto-public-nav__locale-mobile sm:hidden"><Globe2 aria-hidden="true" className="size-4" /><select aria-label={copy.language} value={locale} onChange={(event) => setLocale(event.target.value as Locale)}>{LOCALE_OPTIONS.map((item) => <option key={item.code} value={item.code}>{item.flag} {item.label}</option>)}</select></label>
          </div>
        </details>
      </nav>
    </header>
  );
}
