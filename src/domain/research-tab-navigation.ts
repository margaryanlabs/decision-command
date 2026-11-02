/**
 * Pure keyboard mapping for the Research Terminal's WAI-ARIA tablist.
 * Up/down and left/right both work because this list is a sidebar on wide
 * screens and a horizontal rail on narrow screens.
 * Never causes a route change or triggers a research/data operation.
 */
export const RESEARCH_TAB_IDS = [
  "overview", "market", "discovery", "prospective", "factory", "governance",
] as const;

export type ResearchTabId = (typeof RESEARCH_TAB_IDS)[number];

export function nextResearchTab(
  active: ResearchTabId,
  key: string,
): ResearchTabId | null {
  const index = RESEARCH_TAB_IDS.indexOf(active);
  if (index === -1) return null;
  if (key === "Home") return RESEARCH_TAB_IDS[0] ?? null;
  if (key === "End") return RESEARCH_TAB_IDS[RESEARCH_TAB_IDS.length - 1] ?? null;
  if (key === "ArrowRight" || key === "ArrowDown") {
    return RESEARCH_TAB_IDS[(index + 1) % RESEARCH_TAB_IDS.length] ?? null;
  }
  if (key === "ArrowLeft" || key === "ArrowUp") {
    return RESEARCH_TAB_IDS[(index - 1 + RESEARCH_TAB_IDS.length) % RESEARCH_TAB_IDS.length] ?? null;
  }
  return null;
}
