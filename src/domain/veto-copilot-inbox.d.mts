import type {SentinelSnapshot,SentinelSymbol,Direction} from "./veto-ai-sentinel.ts";
export type InboxKind="CONFIRMED"|"INVALIDATED"|"EXPIRED"|"DATA_GAP"|"CANCELLED"|"MONITORING_DISABLED"|"DATA_OVERDUE";
export type InboxItem=Readonly<{id:string;watchId:string;kind:InboxKind;priority:"ATTENTION"|"CONDITION"|"INFO";symbol:SentinelSymbol;source:"Binance.US Spot 1H";lastObservedMs:number;snapshotMs:number;evidenceId:string;lastClose:number;confirmation:number;invalidation:number;direction:Direction}>;
export type InboxProjection=Readonly<{status:"SNAPSHOT"|"REFRESH_REQUIRED"|"INVALID";items:readonly InboxItem[]}>;
export function projectSentinelInbox(snapshot:SentinelSnapshot|null,symbol:SentinelSymbol,verified:boolean,now:number):InboxProjection;
