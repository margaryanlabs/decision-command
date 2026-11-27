/**
 * V64 presentation-only mobile navigation rules. They never change a market
 * snapshot, Replay cursor, drawings, local persistence or analytical model.
 */
export type MobileChartDockTarget = "chart" | "ask" | "scenarios" | "memory" | "more";
export type MobileChartSpace = "charts" | "radar" | "memory" | "research";
export type MobileChartContextTab = "overview" | "structure" | "context" | "scenarios" | "evidence" | "ask";
export type MobileChartSheetStop = "peek" | "half";

export type MobileChartNavigationState = {
  panelOpen: boolean;
  timelineOpen: boolean;
  moreOpen: boolean;
  space: MobileChartSpace;
  tab: MobileChartContextTab;
};

/** Never show Charts as active while Time Machine or a panel covers it. */
export function activeMobileChartDockTarget(
  state: Readonly<MobileChartNavigationState>,
): MobileChartDockTarget | null {
  if (state.moreOpen) return "more";
  if (state.panelOpen) {
    if (state.space === "memory") return "memory";
    if (state.space !== "charts") return null;
    if (state.tab === "ask") return "ask";
    if (state.tab === "scenarios") return "scenarios";
    // Overview/evidence/structure come from contextual actions, not a dock tab.
    return null;
  }
  // Replay/Time Machine is a separate research route under More.
  if (state.timelineOpen) return null;
  return "chart";
}

/**
 * A lightweight overview should not cover most of the mobile chart.
 * Chat, scenario setup, evidence, research and memory need room for controls.
 * Users can still expand any sheet with its existing button or swipe handle.
 */
export function initialMobileChartSheetStop(
  space: MobileChartSpace,
  tab: MobileChartContextTab,
): MobileChartSheetStop {
  return space === "charts" && tab === "overview" ? "peek" : "half";
}
