import type {EyeWarningReport} from "./eye-early-warning.ts";
import type {EyeNarrativeEvolution} from "./eye-narrative-evolution.ts";
import type {EyeInformationDivergence} from "./eye-information-divergence.ts";

export type EyeWarningCenter={
  asOf:number;storage:"PROCESS_MEMORY";world:EyeWarningReport|null;
  narrative:EyeNarrativeEvolution|null;divergence:EyeInformationDivergence|null;
  decision:"WAIT";authorizesTrade:false;crossDomainJoin:false;
};
/** Independent reports share a read cutoff, not necessarily collection times.
 * Null means unavailable; never turn absence into zero observed changes. */
export function buildEyeWarningCenter(asOf:number,world:EyeWarningReport|null,narrative:EyeNarrativeEvolution|null,divergence:EyeInformationDivergence|null):EyeWarningCenter|null{
  if(!Number.isSafeInteger(asOf)||asOf<=0)return null;
  const admitted=<T extends {asOf:number}>(v:T|null):T|null=>v&&v.asOf===asOf?structuredClone(v):null;
  const w=admitted(world),n=admitted(narrative),d=admitted(divergence);
  if(w)w.items=w.state==="OBSERVED"?w.items.slice(0,140):[];
  if(n&&n.state!=="OBSERVED")n.sources=[];
  if(d&&d.state!=="OBSERVED")d.pairs=[];
  return {asOf,storage:"PROCESS_MEMORY",world:w,narrative:n,divergence:d,decision:"WAIT",authorizesTrade:false,crossDomainJoin:false};
}
