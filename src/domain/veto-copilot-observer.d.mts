import type {ObserverMarketEvent} from "./veto-copilot-market-events.mjs";
import type {DecisionDelta} from "./veto-charts-decision-delta.ts";
export type ObserverObservation=Readonly<{scope:string;close:number;step:number;fingerprint:string;previousFingerprint?:string;replay:boolean}>;
export type ObserverState="IDLE"|"WATCHING"|"EXPIRED"|"STOPPED"|"DATA_UNAVAILABLE"|"SCOPE_CHANGED"|"DATA_CORRECTED"|"DATA_GAP";
export type ObserverEvent=ObserverMarketEvent|Readonly<{id:string;kind:"STRUCTURE_DIRECTION_CHANGED";scope:string;before:"UP"|"DOWN"|"RANGE";after:"UP"|"DOWN"|"RANGE";from:number;to:number}>;
export type ObserverSnapshot=Readonly<{state:ObserverState;anchor:Readonly<{scope:string;close:number;step:number;fingerprint:string}>|null;expires:number;events:readonly ObserverEvent[];count:number}>;
export function createCopilotObserver():Readonly<{
 start(o:ObserverObservation|null,now:number,duration:number):boolean;
 observe(o:ObserverObservation|null,now:number,calculate:()=>DecisionDelta,classify?:(delta:DecisionDelta)=>readonly ObserverMarketEvent[]):ObserverSnapshot;
 tick(now:number):ObserverSnapshot;
 stop():ObserverSnapshot;
 snapshot():ObserverSnapshot;
}>;
