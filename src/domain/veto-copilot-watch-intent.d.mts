import type {SentinelSymbol,Direction} from "./veto-ai-sentinel.ts";
export type WatchIntent=Readonly<{version:"copilot-watch-intent-v1";symbol:SentinelSymbol;venue:"binance_us";market_type:"spot";timeframe:"1h";direction:Direction;confirmation:number;invalidation:number;hours:number;trigger:"CLOSED_CANDLE_STRICT";delivery:"IN_APP_READ_ONLY";requiresFreshServerAnchor:true}>;
export type WatchClarification=Readonly<{status:"NEEDS_CLARIFICATION";reason:"FORMAT"|"DIRECTION"|"LEVELS"|"DURATION"|"CONTEXT"}>;
export type WatchParsed=Readonly<{status:"DRAFT_ONLY";intent:WatchIntent}>;
export type WatchTicket=WatchParsed&Readonly<{scopeKey:string}>;
export type WatchConfirmed=Readonly<{status:"CONFIRMED_LOCAL_DRAFT";intent:WatchIntent;scopeKey:string}>;
export function parseWatchInstruction(input:unknown):WatchParsed|WatchClarification;
export function createWatchIntentReview():Readonly<{propose(input:unknown,scopeKey:string):WatchTicket|WatchClarification;cancel():void;confirm(ticket:WatchTicket,scopeKey:string):WatchConfirmed|null;current(scopeKey:string):WatchConfirmed|null}>;
