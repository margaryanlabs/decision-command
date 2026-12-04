import type {EyeCouncilReport} from "./eye-council-summary.ts";
export type CouncilArchiveItem=Readonly<{run_id:string;finished_at:string;status:"COMPLETED"|"INCOMPLETE";model:string;evidence_hash:string;report_hash:string}>;
export function readCouncilArchiveIndex(raw:unknown):readonly CouncilArchiveItem[]|null;
export function archivedCouncilMatches(report:EyeCouncilReport|null,selected:CouncilArchiveItem|undefined):boolean;
