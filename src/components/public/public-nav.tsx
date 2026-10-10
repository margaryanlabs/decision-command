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

        <nav className="hidden items-center gap-1 2xl:flex" aria-label="Public navigation">
          <Link to="/live" onClick={() => trackNav("veto_now")} className="inline-flex items-center gap-2 rounded-xl border border-primary/10 bg-primary/[.035] px-3 py-2 text-xs font-semibold text-primary transition hover:border-primary/20 hover:bg-primary/[.06]"><Radio className="size-3.5" />VETO NOW</Link>
          <Link to="/explore" onClick={() => trackNav("visual_explorer")} className="rounded-xl border border-primary/15 bg-primary/[.045] px-3 py-2 text-xs font-semibold text-[#ff9a87] transition hover:border-primary/35 hover:bg-primary/[.08]">{locale==="ru"?"Обзор VETO":"EXPLORE"}</Link>
          <Link to="/bot" onClick={() => trackNav("veto_agent")} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-white/[.035] hover:text-foreground"><Bot className="size-3.5" />{copy.agent}</Link>
          <Link to="/markets" onClick={() => trackNav("markets")} className="rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-white/[.035] hover:text-foreground">{copy.markets}</Link>
          <Link to="/academy" onClick={() => trackNav("academy")} className="rounded-xl px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-white/[.035]">ACADEMY</Link>
          <Link to="/data" onClick={() => trackNav("data_observatory")} className="rounded-xl px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-white/[.035]">DATA</Link>
          <Link to="/research-ops" onClick={() => trackNav("research_mission")} className="rounded-xl border border-[#ff6b59]/25 bg-[#ff6b59]/[.05] px-3 py-2 text-xs font-semibold text-[#ff9c87] transition hover:border-[#ff6b59]/50">{locale==="ru"?"ЛАБОРАТОРИЯ":"RESEARCH"}</Link>
          <Link to="/research-prospective" onClick={() => trackNav("research_prospective")} className="rounded-xl border border-[#ff8069]/25 bg-[#ff8069]/[.05] px-3 py-2 text-xs font-semibold text-[#ffae9b] transition hover:border-[#ff8069]/55">PROSPECTIVE</Link>
          <Link to="/research-discovery" onClick={() => trackNav("research_discovery")} className="rounded-xl border border-[#ff8069]/25 bg-[#ff8069]/[.05] px-3 py-2 text-xs font-semibold text-[#ffae9b] transition hover:border-[#ff8069]/55">DISCOVERY</Link>
          <Link to="/alpha-factory" onClick={() => trackNav("alpha_factory")} className="rounded-xl border border-[#ff8069]/25 bg-[#ff8069]/[.05] px-3 py-2 text-xs font-semibold text-[#ffae9b] transition hover:border-[#ff8069]/55">ALPHA FACTORY</Link>
          <Link to="/forward-paper" onClick={() => trackNav("forward_research")} className="rounded-xl border border-[#ff6b59]/25 bg-[#ff6b59]/[.05] px-3 py-2 text-xs font-semibold text-[#ff907d] transition hover:border-[#ff6b59]/50 hover:bg-[#ff6b59]/10">FORWARD</Link>
          <Link to="/frontier" onClick={() => trackNav("financial_frontier")} className="rounded-xl border border-primary/20 bg-primary/[.035] px-3 py-2 text-xs font-semibold tracking-[.07em] text-primary transition hover:border-primary/40 hover:bg-primary/[.08]">FRONTIER</Link>
          <Link to="/proof" onClick={() => trackNav("proof_of_intelligence")} className="rounded-xl px-3 py-2 text-xs font-semibold text-[#ff947f] transition hover:bg-white/[.035] hover:text-foreground">PROOF</Link>
          <Link to="/pricing" onClick={() => trackNav("pricing")} className="rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-white/[.035] hover:text-foreground">{copy.pricing}</Link>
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
        <nav className="mx-auto flex max-w-[1600px] gap-1 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Mobile public navigation">
          <Link to="/explore" onClick={() => trackNav("visual_explorer_mobile")} className="shrink-0 rounded-lg border border-primary/15 bg-primary/[.06] px-3 py-2 text-[11px] font-semibold text-[#ff9a87]">{locale==="ru"?"КАРТА VETO":"EXPLORE"}</Link>
          <Link to="/research-ops" onClick={() => trackNav("research_mission_mobile")} className="shrink-0 rounded-lg border border-[#ff6b59]/30 bg-[#ff6b59]/[.07] px-3 py-2 text-[11px] font-semibold text-[#ff9c87]">{locale==="ru"?"RESEARCH LAB":"RESEARCH LAB"}</Link>
          <Link to="/academy" onClick={() => trackNav("academy")} className="shrink-0 rounded-lg px-3 py-2 text-[11px] font-semibold text-foreground">ACADEMY</Link>
          <Link to="/data" onClick={() => trackNav("data_observatory")} className="shrink-0 rounded-lg px-3 py-2 text-[11px] font-semibold text-foreground">DATA</Link>
          <Link to="/research-prospective" onClick={() => trackNav("research_prospective_mobile")} className="inline-flex shrink-0 rounded-lg border border-[#ff8069]/30 bg-[#ff8069]/[.065] px-3 py-2 text-[11px] font-semibold text-[#ffb09c]">PROSPECTIVE</Link>
          <Link to="/research-discovery" onClick={() => trackNav("research_discovery_mobile")} className="inline-flex shrink-0 rounded-lg border border-[#ff8069]/30 bg-[#ff8069]/[.065] px-3 py-2 text-[11px] font-semibold text-[#ffb09c]">DISCOVERY</Link>
          <Link to="/alpha-factory" onClick={() => trackNav("alpha_factory_mobile")} className="inline-flex shrink-0 rounded-lg border border-[#ff8069]/30 bg-[#ff8069]/[.065] px-3 py-2 text-[11px] font-semibold text-[#ffb09c]">ALPHA FACTORY</Link>
          <Link to="/forward-paper" onClick={() => trackNav("forward_research")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#ff6b59]/30 bg-[#ff6b59]/[.055] px-3 py-2 text-[11px] font-semibold text-[#ff907d]">FORWARD</Link>
          <Link to="/frontier" onClick={() => trackNav("financial_frontier")} className="shrink-0 rounded-lg border border-primary/15 bg-primary/[.05] px-3 py-2 text-[11px] font-semibold text-primary">FRONTIER</Link>
          <Link to="/live" onClick={() => trackNav("veto_now")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary/[.04] px-3 py-2 text-[11px] font-semibold text-primary"><Radio className="size-3" />VETO NOW</Link>
          <Link to="/bot" onClick={() => trackNav("veto_agent")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] text-muted-foreground hover:bg-white/[.035] hover:text-foreground"><Bot className="size-3" />{copy.agent}</Link>
          <Link to="/markets" onClick={() => trackNav("markets")} className="shrink-0 rounded-lg px-3 py-2 text-[11px] text-muted-foreground hover:bg-white/[.035] hover:text-foreground">{copy.markets}</Link>
          <Link to="/proof" onClick={() => trackNav("proof_of_intelligence")} className="shrink-0 rounded-lg px-3 py-2 text-[11px] font-semibold text-[#ff947f]">PROOF</Link>
          <Link to="/pricing" onClick={() => trackNav("pricing")} className="shrink-0 rounded-lg px-3 py-2 text-[11px] text-muted-foreground hover:bg-white/[.035] hover:text-foreground">{copy.pricing}</Link>
          <label className="relative inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/[.06] px-3 py-2 text-[11px] text-muted-foreground sm:hidden"><Globe2 className="size-3" /><select aria-label={copy.language} value={locale} onChange={(event) => setLocale(event.target.value as Locale)} className="max-w-[110px] appearance-none bg-transparent pr-3 outline-none">{LOCALE_OPTIONS.map((item) => <option key={item.code} value={item.code} className="bg-[#0b0c0f] text-foreground">{item.label}</option>)}</select><span className="pointer-events-none absolute right-2 text-[8px]">⌄</span></label>
        </nav>
      </div>
    </header>
  );
}
