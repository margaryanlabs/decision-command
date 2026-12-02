import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Bot,
  BrainCircuit,
  ChartNoAxesCombined,
  Eye,
  LayoutDashboard,
  PlugZap,
  ShieldAlert,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";

/**
 * One small contextual wayfinder across VETO's deep professional workspaces.
 * Global five-stop navigation remains in AppShell; this only makes the next
 * evidence/authority boundary discoverable, without implying execution.
 */
export type VetoWorkspace = "portfolio" | "agent" | "research" | "gods-eye";
type Target =
  | "/app"
  | "/markets"
  | "/portfolio"
  | "/bots"
  | "/intelligence"
  | "/gods-eye"
  | "/connections"
  | "/risk"
  | "/analytics";
type JourneyLink = { to: Target; en: string; ru: string; icon: LucideIcon };

const WORKSPACES: Record<
  VetoWorkspace,
  { code: string; en: string; ru: string; links: readonly JourneyLink[] }
> = {
  portfolio: {
    code: "03 / CAPITAL",
    en: "Capital evidence",
    ru: "Доказательства капитала",
    links: [
      { to: "/connections", en: "Read-only sources", ru: "Read-only источники", icon: PlugZap },
      { to: "/risk", en: "Risk Gate", ru: "Риск-контроль", icon: ShieldAlert },
      { to: "/bots", en: "Agent authority", ru: "Допуск агента", icon: Bot },
    ],
  },
  agent: {
    code: "04 / AGENT",
    en: "Controlled execution",
    ru: "Контроль исполнения",
    links: [
      { to: "/portfolio", en: "Portfolio", ru: "Портфель", icon: Wallet },
      { to: "/risk", en: "Risk Gate", ru: "Риск-контроль", icon: ShieldAlert },
      { to: "/app", en: "Decision", ru: "Решение", icon: LayoutDashboard },
    ],
  },
  research: {
    code: "05 / RESEARCH",
    en: "Evidence & learning",
    ru: "Доказательства и обучение",
    links: [
      { to: "/app", en: "Return to Decision", ru: "К решению", icon: LayoutDashboard },
      { to: "/bots", en: "Agent gates", ru: "Контроль агента", icon: Bot },
      { to: "/analytics", en: "Review outcomes", ru: "Проверить исходы", icon: ChartNoAxesCombined },
    ],
  },
  "gods-eye": {
    code: "06 / EVIDENCE",
    en: "VETO Eye · World & Evidence",
    ru: "VETO Eye · Мир и доказательства",
    links: [
      { to: "/app", en: "Decision", ru: "Решение", icon: LayoutDashboard },
      { to: "/markets", en: "Markets", ru: "Рынки", icon: ChartNoAxesCombined },
      { to: "/intelligence", en: "Research", ru: "Исследования", icon: BrainCircuit },
    ],
  },
};

export function WorkspaceWayfinder({ workspace }: { workspace: VetoWorkspace }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const current = WORKSPACES[workspace];

  return (
    <nav
      aria-label={ru ? "Связанные рабочие области VETO" : "Related VETO workspaces"}
      className="veto-ds-wayfinder"
      data-workspace={workspace}
    >
      <div className="veto-ds-wayfinder__identity">
        <Eye aria-hidden="true" className="size-4 text-primary" />
        <span className="veto-ds-wayfinder__code">{current.code}</span>
        <strong>{ru ? current.ru : current.en}</strong>
      </div>
      <div className="veto-ds-wayfinder__links">
        {current.links.map(({ to, icon: Icon, en, ru: ruLabel }) => (
          <Link key={to} to={to} className="veto-ds-wayfinder__link">
            <Icon size={15} aria-hidden="true" />
            <span>{ru ? ruLabel : en}</span>
            <ArrowUpRight size={13} aria-hidden="true" className="veto-ds-wayfinder__arrow" />
          </Link>
        ))}
      </div>
    </nav>
  );
}
