/**
 * V198: compact mobile chart toolbar. Display/navigation only.
 * These are existing V18 actions, not new commands or trade permissions.
 */
export type V198ChartQuickAction = "evidence" | "history" | "focus";
export type V198ChartActionEntry = {
  id: V198ChartQuickAction;
  enabled: boolean;
};
export function v198ChartMoreActions(researchOnly: boolean): readonly V198ChartActionEntry[] {
  return [
    {id: "evidence", enabled: !researchOnly},
    {id: "history", enabled: true},
    {id: "focus", enabled: true},
  ];
}
