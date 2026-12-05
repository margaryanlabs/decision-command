import type {VetoMarket} from "./veto-market-catalog.ts";
import type {VetoLiquidityResult} from "./veto-charts-v71-liquidity.ts";
export function sentinelPreviewEnabled(env:Readonly<Record<string,unknown>>):boolean;
export function currentLiquidityReference(input:{symbol:string;quote:string;market:VetoMarket|null;enabled:boolean;bookCurrent:boolean;liquidity:VetoLiquidityResult;now:number}):{state:"LOCAL_CURRENT_OBSERVATION"|"INSUFFICIENT_DATA";observedAt:number|null;archiveState:"NOT_PERSISTED";score:null;tradeAuthorized:false};
