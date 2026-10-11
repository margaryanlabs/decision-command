import { Link } from "@tanstack/react-router";
import { ArrowRight, Bot, Globe2, Radio } from "lucide-react";
import { Wordmark } from "@/components/shared/logo";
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
};

export function PublicNav() {
  const { locale, setLocale } = useI18n();
  const copy = PUBLIC_COPY[locale];
  const trackNav = (destination: string) => trackProductEvent("cta_click", { source: "public_nav", destination, locale });

  return (
    <header className="sticky top-0 z-50 border-b border-white/[.055] bg-[#050607]/82 backdrop-blur-2xl">
      <div className="mx-auto flex h-[72px] max-w-[1600px] min-w-0 items-center justify-between gap-2 px-3 min-[380px]:gap-3 min-[380px]:px-5 sm:px-8">
        <Link to="/" onClick={() => trackNav("home")} aria-label="VETO home" className="shrink-0"><Wordmark size="md" /></Link>

        <nav className="hidden items-center gap-1 xl:flex" aria-label="Public navigation">
          <Link to="/live" onClick={() => trackNav("veto_now")} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-primary/15 bg-primary/[.04] px-3 text-xs font-bold text-[#ff9e87]"><Radio className="size-3.5"/>{locale==="ru"?"Обзор":"Overview"}</Link>
          <Link to="/markets" onClick={() => trackNav("markets")} className="inline-flex min-h-10 items-center rounded-xl px-3 text-xs font-semibold text-foreground/80 hover:bg-white/[.05]">{copy.markets}</Link>
          <Link to="/auth" onClick={() => trackNav("my_veto")} className="inline-flex min-h-10 items-center rounded-xl px-3 text-xs font-semibold text-foreground/80 hover:bg-white/[.05]">{locale==="ru"?"Мой VETO":"My VETO"}</Link>
          <Link to="/research-terminal" onClick={() => trackNav("research_terminal")} className="inline-flex min-h-10 items-center rounded-xl px-3 text-xs font-semibold text-foreground/80 hover:bg-white/[.05]">{locale==="ru"?"Исследования":"Research"}</Link>
          <Link to="/academy" onClick={() => trackNav("academy")} className="inline-flex min-h-10 items-center rounded-xl px-3 text-xs font-semibold text-foreground/80 hover:bg-white/[.05]">{locale==="ru"?"Академия":"Academy"}</Link>
          <Link to="/pricing" onClick={() => trackNav("pricing")} className="inline-flex min-h-10 items-center rounded-xl px-3 text-xs font-semibold text-foreground/80 hover:bg-white/[.05]">{copy.pricing}</Link>
          <details className="group relative">
            <summary className="flex min-h-10 cursor-pointer list-none items-center rounded-xl px-2 text-xs font-semibold text-muted-foreground hover:bg-white/[.05]">{locale==="ru"?"Ещё":"More"} <span className="ml-1" aria-hidden="true">⌄</span></summary>
            <div className="absolute right-0 top-full z-[70] mt-2 grid min-w-[225px] gap-1 rounded-xl border border-white/15 bg-[#10151b] p-2 shadow-2xl">
              <Link to="/explore" className="rounded-lg px-3 py-2 text-xs hover:bg-white/10">{locale==="ru"?"Все возможности":"Explore VETO"}</Link>
              <Link to="/data" className="rounded-lg px-3 py-2 text-xs hover:bg-white/10">{locale==="ru"?"Данные и источники":"Data & evidence"}</Link>
              <Link to="/frontier" className="rounded-lg px-3 py-2 text-xs hover:bg-white/10">Financial Frontier</Link>
              <Link to="/forward-paper" className="rounded-lg px-3 py-2 text-xs hover:bg-white/10">Paper Observatory</Link>
              <Link to="/proof" className="rounded-lg px-3 py-2 text-xs hover:bg-white/10">{locale==="ru"?"Доказательства":"Proof"}</Link>
              <Link to="/bot" className="rounded-lg px-3 py-2 text-xs hover:bg-white/10">{copy.agent}</Link>
            </div>
          </details>
        </nav>

        <div className="flex min-w-0 items-center gap-2">
          <label className="relative hidden h-10 items-center gap-2 rounded-xl border border-white/[.075] bg-white/[.02] px-3 text-muted-foreground transition hover:border-white/[.14] hover:text-foreground sm:flex">
            <Globe2 className="size-3.5" />
            <span className="sr-only">{copy.language}</span>
            <select aria-label={copy.language} value={locale} onChange={(event) => setLocale(event.target.value as Locale)} className="max-w-[110px] cursor-pointer appearance-none bg-transparent pr-3 text-[9px] font-semibold tracking-[.08em] text-foreground outline-none xl:max-w-[140px]">
              {LOCALE_OPTIONS.map((item) => <option key={item.code} value={item.code} className="bg-[#0b0c0f] text-foreground">{item.label}</option>)}
            </select>
            <span className="pointer-events-none absolute right-2 text-[8px]">⌄</span>
          </label>
          <Link to="/auth" aria-label={copy.create} onClick={() => trackProductEvent("signup_start", { source: "public_nav", locale })} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-xs font-semibold text-primary-foreground shadow-[0_12px_36px_rgba(255,85,61,.12)] transition hover:-translate-y-px sm:px-4 sm:text-sm">
            <span className="hidden max-w-[128px] truncate min-[380px]:inline sm:max-w-none">{copy.create}</span><ArrowRight className="size-4 shrink-0" />
          </Link>
        </div>
      </div>

      <div className="border-t border-white/[.04] 2xl:hidden">
        <nav className="mx-auto flex max-w-[1600px] gap-1 overflow-x-auto px-3 py-2 [scrollbar-width:thin]" aria-label="Mobile public navigation">
          <Link to="/live" className="shrink-0 rounded-lg border border-primary/20 bg-primary/[.06] px-3 py-2.5 text-xs font-bold text-[#ff9e86]">{locale==="ru"?"Обзор":"Overview"}</Link>
          <Link to="/markets" className="shrink-0 rounded-lg px-3 py-2.5 text-xs font-semibold">{copy.markets}</Link>
          <Link to="/auth" className="shrink-0 rounded-lg px-3 py-2.5 text-xs font-semibold">{locale==="ru"?"Мой VETO":"My VETO"}</Link>
          <Link to="/research-terminal" className="shrink-0 rounded-lg px-3 py-2.5 text-xs font-semibold">{locale==="ru"?"Исследования":"Research"}</Link>
          <Link to="/academy" className="shrink-0 rounded-lg px-3 py-2.5 text-xs font-semibold">{locale==="ru"?"Академия":"Academy"}</Link>
          <Link to="/pricing" className="shrink-0 rounded-lg px-3 py-2.5 text-xs font-semibold">{copy.pricing}</Link>
          <Link to="/explore" className="shrink-0 rounded-lg px-3 py-2.5 text-xs text-muted-foreground">{locale==="ru"?"Все разделы":"All tools"}</Link>
          <label className="relative inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/[.08] px-3 py-2 text-xs text-muted-foreground sm:hidden">
            <Globe2 className="size-3"/><select aria-label={copy.language} value={locale} onChange={(event) => setLocale(event.target.value as Locale)} className="max-w-[110px] appearance-none bg-transparent pr-3 outline-none">{LOCALE_OPTIONS.map(item=><option key={item.code} value={item.code} className="bg-[#0b0c0f] text-foreground">{item.label}</option>)}</select>
          </label>
        </nav>
      </div>
    </header>
  );
}
