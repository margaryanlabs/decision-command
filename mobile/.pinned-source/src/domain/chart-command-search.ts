/**
 * Search is offline, deterministic and independent of market data / models.
 * An explicit list of navigation commands is all that can be executed.
 */
export type ChartSearchableCommand = {
  id: string;
  group: "market" | "timeframe" | "workspace" | "research" | "appearance";
  labelRu: string;
  labelEn: string;
  keywords?: string;
  featured?: boolean;
};

const normalize = (text: string) =>
  text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

export function searchChartCommands<T extends ChartSearchableCommand>(
  commands: readonly T[], query: string, ru: boolean, limit = 12,
): T[] {
  if (!Number.isInteger(limit) || limit < 1) return [];
  const value = normalize(query);
  if (!value) return commands.filter((c) => c.featured).slice(0, limit);
  const terms = value.split(" ").filter(Boolean);
  return commands.map((command, index) => {
    const primary = normalize(ru ? command.labelRu : command.labelEn);
    const combined = normalize(
      [command.labelRu, command.labelEn, command.keywords ?? "", command.group]
        .join(" "),
    );
    if (!terms.every((term) => combined.includes(term))) return null;
    const score = primary === value ? 4 :
      primary.startsWith(value) ? 3 :
        primary.includes(value) ? 2 : 1;
    return {command, index, score};
  }).filter((item): item is {command:T; index:number; score:number} => item != null)
    .sort((a,b) => b.score-a.score || a.index-b.index)
    .slice(0,limit).map((item) => item.command);
}
