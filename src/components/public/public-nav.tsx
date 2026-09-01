import { Link } from "@tanstack/react-router";
import { ArrowRight, Languages, Radio } from "lucide-react";
import { Wordmark } from "@/components/shared/logo";
import { useI18n } from "@/lib/i18n";
import { trackProductEvent } from "@/lib/product-analytics";

export function PublicNav() {
  const { locale, setLocale } = useI18n();
  const ru = locale === "ru";
  const trackNav = (destination: string) => trackProductEvent("cta_click", { source: "public_nav", destination });

  return (
    <header className="sticky top-0 z-50 border-b border-white/[.055] bg-[#050607]/82 backdrop-blur-2xl">
      <div className="mx-auto flex h-[72px] max-w-[1600px] items-center justify-between gap-4 px-5 sm:px-8">
        <Link to="/" onClick={() => trackNav("home")} aria-label="VETO home"><Wordmark size="md" /></Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Public navigation">
          <Link to="/live" onClick={() => trackNav("veto_live")} className="inline-flex items-center gap-2 rounded-xl border border-primary/10 bg-primary/[.035] px-3 py-2 text-xs font-semibold text-primary transition hover:border-primary/20 hover:bg-primary/[.06]"><Radio className="size-3.5" />VETO LIVE</Link>
          <Link to="/why-veto" onClick={() => trackNav("why_veto")} className="rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-white/[.035] hover:text-foreground">{ru ? "Почему VETO" : "Why VETO"}</Link>
          <Link to="/pricing" onClick={() => trackNav("pricing")} className="rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-white/[.035] hover:text-foreground">{ru ? "Тарифы" : "Pricing"}</Link>
          <Link to="/faq" onClick={() => trackNav("faq")} className="rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-white/[.035] hover:text-foreground">FAQ</Link>
          <Link to="/markets" onClick={() => trackNav("markets")} className="rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-white/[.035] hover:text-foreground">{ru ? "Рынок" : "Markets"}</Link>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLocale(locale === "en" ? "ru" : "en")}
            className="hidden h-10 items-center gap-2 rounded-xl border border-white/[.075] bg-white/[.02] px-3 text-[9px] font-semibold tracking-[.14em] text-muted-foreground transition hover:border-white/[.14] hover:text-foreground sm:flex"
            aria-label="Switch language"
          >
            <Languages className="size-3.5" />
            {locale.toUpperCase()}
          </button>
          <Link
            to="/auth"
            onClick={() => trackProductEvent("signup_start", { source: "public_nav" })}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_12px_36px_rgba(255,85,61,.12)] transition hover:-translate-y-px"
          >
            {ru ? "Создать My VETO" : "Create My VETO"}
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>

      <div className="border-t border-white/[.04] lg:hidden">
        <nav className="mx-auto flex max-w-[1600px] gap-1 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Mobile public navigation">
          <Link to="/live" onClick={() => trackNav("veto_live")} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary/[.04] px-3 py-2 text-[11px] font-semibold text-primary"><Radio className="size-3" />VETO LIVE</Link>
          <Link to="/why-veto" onClick={() => trackNav("why_veto")} className="shrink-0 rounded-lg px-3 py-2 text-[11px] text-muted-foreground hover:bg-white/[.035] hover:text-foreground">{ru ? "Почему VETO" : "Why VETO"}</Link>
          <Link to="/pricing" onClick={() => trackNav("pricing")} className="shrink-0 rounded-lg px-3 py-2 text-[11px] text-muted-foreground hover:bg-white/[.035] hover:text-foreground">{ru ? "Тарифы" : "Pricing"}</Link>
          <Link to="/faq" onClick={() => trackNav("faq")} className="shrink-0 rounded-lg px-3 py-2 text-[11px] text-muted-foreground hover:bg-white/[.035] hover:text-foreground">FAQ</Link>
          <Link to="/markets" onClick={() => trackNav("markets")} className="shrink-0 rounded-lg px-3 py-2 text-[11px] text-muted-foreground hover:bg-white/[.035] hover:text-foreground">{ru ? "Рынок" : "Markets"}</Link>
        </nav>
      </div>
    </header>
  );
}