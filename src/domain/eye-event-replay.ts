import type {EyeEventCapture} from "./eye-event-history.ts";
import type {WorldEventsSnapshot} from "./world-event-sources.ts";

export type EyeReplaySnapshot={
  storage:"PROCESS_MEMORY";requestedAt:number;state:"AVAILABLE"|"NO_CAPTURE"|"OUTSIDE_RETENTION";
  capturedAt:number|null;snapshot:WorldEventsSnapshot|null;
};
export function parseEyeReplayUtc(value:string):number|null{
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return null;
  const at=Date.parse(value+":00Z");
  return Number.isSafeInteger(at)&&at>0&&new Date(at).toISOString().slice(0,16)===value?at:null;
}
/** Select the latest recorded snapshot at or before the cutoff, not a
 * reconstructed current-feed history. Never expose future capture metadata. */
export function selectEyeReplaySnapshot(captures:readonly EyeEventCapture[],asOf:number,discarded:number):EyeReplaySnapshot|null{
  if(!Number.isSafeInteger(asOf)||asOf<=0||!Number.isSafeInteger(discarded)||discarded<0||captures.length>256)return null;
  let chosen:EyeEventCapture|undefined,previous=0;
  for(const c of captures){
    if(!Number.isSafeInteger(c.capturedAt)||c.capturedAt<=previous)return null;
    previous=c.capturedAt;
    if(c.capturedAt>asOf)break;
    chosen=c;
  }
  return {storage:"PROCESS_MEMORY",requestedAt:asOf,
    state:chosen?"AVAILABLE":discarded>0?"OUTSIDE_RETENTION":"NO_CAPTURE",
    capturedAt:chosen?.capturedAt??null,snapshot:chosen?structuredClone(chosen.snapshot):null};
}
