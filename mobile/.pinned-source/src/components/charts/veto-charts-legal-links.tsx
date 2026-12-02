import { Link } from "@tanstack/react-router";
import { localizedPublicHref } from "@/lib/veto-charts-public-seo";
export type VetoLegalKind = "terms" | "privacy" | "risk" | "support" | "billing" | "refund";
export const VETO_LEGAL_PAGES: {kind: VetoLegalKind; href: string; en: string; ru: string}[] = [
  {kind:"terms",href:"/terms",en:"Terms",ru:"Условия"},
  {kind:"privacy",href:"/privacy",en:"Privacy",ru:"Приватность"},
  {kind:"risk",href:"/risk-disclosure",en:"Risk",ru:"Риски"},
  {kind:"billing",href:"/billing-policy",en:"Billing",ru:"Оплата"},
  {kind:"refund",href:"/refund-policy",en:"Refunds",ru:"Возвраты"},
  {kind:"support",href:"/support",en:"Support",ru:"Поддержка"},
];
export function VetoLegalLinks({ ru, compact = false }: {ru:boolean;compact?:boolean}) {
  return <nav className={"v45-legal-links" + (compact ? " is-compact" : "")}
    aria-label={ru ? "Юридическая информация VETO Charts" : "VETO Charts legal information"}>
    {VETO_LEGAL_PAGES.map(p => import.meta.env.VITE_CHARTS_REVIEW === "true"
      ? <Link key={p.kind} to={p.href}>{ru ? p.ru : p.en}</Link>
      : <a key={p.kind} href={localizedPublicHref(p.href, ru ? "ru" : "en")}>{ru ? p.ru : p.en}</a>)}
  </nav>;
}
