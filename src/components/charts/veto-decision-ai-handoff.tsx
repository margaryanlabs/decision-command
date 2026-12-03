import { ArrowUpRight, LockKeyhole } from "lucide-react";
import { decisionAiAssetHref, decisionAiNavigationAvailable } from "@/domain/veto-pcc-ai-handoff";
import { chartsProductSite } from "@/lib/veto-charts-public-seo";

/** Explicit per-navigation choice; no remembered consent and no private transfer.
 * The destination independently authenticates any restricted AI capability.
 */
export function VetoDecisionAiHandoff({symbol,ru}:{symbol:unknown;ru:boolean}) {
  const href=decisionAiAssetHref(symbol, ru ? "ru" : "en");
  if (!href || !decisionAiNavigationAvailable(chartsProductSite,import.meta.env["VITE_CHARTS_REVIEW"])) return null;
  return <details className="pcc-ai-handoff" data-pcc-ai-handoff>
    <summary>{ru?"Продолжить анализ актива в VETO AI":"Continue asset analysis in VETO AI"}</summary>
    <p>{ru?"В AI будет передан только выбранный публичный тикер.":"Only the selected public ticker will be passed to AI."} <strong>{String(symbol)}</strong></p>
    <p className="pcc-ai-private-status"><LockKeyhole size={14} aria-hidden="true"/>{ru?"Личная история, гипотезы, цены решения, портфель и риск не передаются. Персональный AI-контекст пока закрыт. Доступ к диалогу проверяет сам VETO AI.":"Private history, hypotheses, decision prices, portfolio and risk are not shared. Personal AI context remains closed. VETO AI independently checks dialogue access."}</p>
    <a className="vi-action" href={href} referrerPolicy="no-referrer">{ru?"Открыть AI только с активом":"Open AI with asset only"}<ArrowUpRight size={15} aria-hidden="true"/></a>
  </details>;
}
