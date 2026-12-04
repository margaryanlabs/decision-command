export type EvidenceTurnPhase="LOCAL"|"PENDING"|"RECEIVED"|"UNAVAILABLE";
export type EvidenceRevealTurn=Readonly<{id:number;phase:EvidenceTurnPhase;fusionOwner?:string;answer:{contextKey:string;evidence:readonly string[]}}>;
export function nextEvidenceReveal(previous:readonly EvidenceRevealTurn[],current:readonly EvidenceRevealTurn[],scope:{contextKey:string;owner:string;visible:boolean;ready:boolean;replaying:boolean}):number|null;
