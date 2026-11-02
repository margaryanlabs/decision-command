import { Link } from "@tanstack/react-router";
import { KeyRound, Link2, PlugZap, ShieldCheck, UserRound, Wallet } from "lucide-react";
import { useI18n } from "@/lib/i18n";

const ITEMS = [
  { to: "/profile", icon: UserRound, en: "Overview", ru: "Обзор" },
  { to: "/account", icon: Link2, en: "Exchange", ru: "Биржа" },
  { to: "/connections", icon: PlugZap, en: "Connections", ru: "Подключения" },
  { to: "/portfolio", icon: Wallet, en: "Portfolio", ru: "Портфель" },
  { to: "/settings", icon: KeyRound, en: "Security", ru: "Безопасность" },
] as const;

export function MyVetoNav() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  return (
    <nav
      aria-label={ru ? "Навигация My VETO" : "My VETO navigation"}
      className="rounded-2xl border border-white/[.07] bg-black/35 p-2 backdrop-blur-xl"
    >
      <div className="flex items-center justify-between gap-3 px-2 pb-2">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg border border-primary/18 bg-primary/[.05] text-primary">
            <ShieldCheck className="size-3.5" />
          </span>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[.12em] text-muted-foreground">MY VETO</div>
            <div className="text-xs text-foreground/75">{ru ? "Личный центр управления" : "Private control plane"}</div>
          </div>
        </div>
        <span className="hidden text-[11px] uppercase tracking-[.07em] text-muted-foreground/65 sm:block">
          {ru ? "Только чтение · серверные ограничения" : "Read-only first · server policy wins"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1 sm:grid-cols-5">
        {ITEMS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="group flex min-h-11 items-center gap-2 rounded-xl border border-transparent px-3 text-xs font-semibold text-muted-foreground transition hover:border-white/[.07] hover:bg-white/[.025] hover:text-foreground"
            activeProps={{
              className:
                "border-primary/20 bg-primary/[.045] text-foreground shadow-[inset_2px_0_0_var(--primary)]",
              "aria-current": "page",
            }}
          >
            <item.icon className="size-3.5 shrink-0 text-primary/80" />
            <span className="min-w-0 break-words leading-4">{ru ? item.ru : item.en}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
