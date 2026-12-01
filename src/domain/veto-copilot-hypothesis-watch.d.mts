import type {Book,Archive,Kind} from "./veto-ai-hypothesis.ts";
import type {SentinelSymbol,SentinelSnapshot} from "./veto-ai-sentinel.ts";
import type {WatchIntent} from "./veto-copilot-watch-intent.mjs";
export type HypothesisAnchor=Readonly<{evidenceId:string;observedMs:number;expiresMs:number}>;
export type HypothesisWatchPreview=Readonly<{status:"PREVIEW_ONLY";scenario:"UP_FIRST"|"DOWN_FIRST";bookId:string;requiredAnchor:HypothesisAnchor;intent:WatchIntent}>;
export type HypothesisWatchBlocked=Readonly<{status:"BLOCKED";reason:"INVALID_BOOK"|"UNSUPPORTED_SCENARIO"|"ANCHOR_EXPIRED"}>;
export function prepareHypothesisWatch(book:Book,symbol:SentinelSymbol,scenario:Kind,now:number):HypothesisWatchPreview|HypothesisWatchBlocked;
export function matchesHypothesisAnchor(required:HypothesisAnchor,snapshot:SentinelSnapshot|null,now:number):boolean;
export function classifyHypothesisArchive(book:Book,archive:Archive|null):Kind|"DIFFERENT_BOOK"|"PENDING"|"INCONCLUSIVE_GAP"|"UNAVAILABLE";
