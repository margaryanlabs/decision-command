import type {ScenarioWatch} from "@/domain/veto-charts-scenario-watch";
export type ChartControllerOptions={
 mobileEmbedded?:boolean;mobileMarket?:string|null;mobileTheme?:"dark"|"light";
 mobileContext?:(value:unknown)=>void;mobileWatchEvents?:(value:ScenarioWatch[])=>void;
 mobileObserverEvents?:(value:readonly unknown[])=>void;mobileActive?:boolean;
 mobileOwnerEpoch?:number;mobileOnMemory?:()=>void;mobileOnAsk?:(reference?:unknown)=>void;
};
export type NativeChartControllerOptions=Omit<ChartControllerOptions,"mobileEmbedded">;
