import { PRODUCTION_DECISION_SYMBOLS } from "./instrument-identity.ts";

/**
 * Financial questions must never fall through to the last NASA/USGS event.
 * An engine-wide status question uses BTC as a clearly labeled sample asset;
 * no evidence from BTC is extrapolated to the remaining VETO universe.
 */
export type VetoAiRoute =
 | {kind:"ENGINE";symbol:string;representative:boolean}
 | {kind:"WORLD"}
 | {kind:"NEEDS_ASSET"};
const aliases:readonly [RegExp,string][]=[
 [/\b(?:bitcoin|btc)\b|биткоин|биткойн/i,"BTC"],
 [/\b(?:ethereum|ether|eth)\b|эфир(?:иум)?/i,"ETH"],
 [/\b(?:solana|sol)\b|солана/i,"SOL"],
];
const engine=/\b(?:veto|decision engine|market safety|core|admission|regime|multimodel|engine)\b|движок|мультимодел|движени[ея] модели/i;
const finance=/\b(?:market|markets|trade|trading|signal|price|buy|sell|short|long|portfolio|crypto|chart|entry|profit|forecast|stop.loss)\b|рынок|рынк|торгов|трейд|сигнал|курс|крипт|портфел|цена|прибыл|прогноз|вход|лонг|шорт|стоп.лосс/i;

export function routeVetoAiQuestion(question:string):VetoAiRoute{
 const q=question.trim().slice(0,300);
 const upper=q.toUpperCase();
 const exact=PRODUCTION_DECISION_SYMBOLS.find(s=>new RegExp("(^|[^A-Z0-9])"+s+"([^A-Z0-9]|$)").test(upper));
 const named=aliases.find(([test])=>test.test(q))?.[1]??null;
 if(exact||named)return {kind:"ENGINE",symbol:exact??named!,representative:false};
 if(engine.test(q))return {kind:"ENGINE",symbol:"BTC",representative:true};
 if(finance.test(q))return {kind:"NEEDS_ASSET"};
 return {kind:"WORLD"};
}
