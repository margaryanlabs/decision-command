import { usePublicEvidence } from "./use-public-evidence";

export type ChampionSwitchCase={
  id:string;
  previous_champion_version:string;
  proposed_champion_version:string;
  status:string;
  opened_by:string;
  opened_at:string;
  canary_started_at:string|null;
  canary_ends_at:string|null;
  cooldown_until:string|null;
  decision_note:string|null;
};

export function useChampionSwitch() {
  const source = usePublicEvidence<ChampionSwitchCase>("/veto_champion_switch_latest?select=*&order=opened_at.desc&limit=10", 15000);
  const status = source.transport === "MISSING_ENV" ? "DEGRADED" : source.transport;
  return { rows: source.rows, status, error: source.error };
}
