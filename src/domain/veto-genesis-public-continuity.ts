import type {GenesisClose} from "./veto-genesis-playback.ts";
/** Only a public replay cutoff and locale cross device boundaries. Never save state or credentials. */
export function readGenesisClose(value:unknown):GenesisClose|undefined{
 switch(value){case 0:case "0":return 0;case 1:case "1":return 1;case 2:case "2":return 2;default:return undefined;}
}
export function genesisCaseHref(step:GenesisClose,ru:boolean):string{
 return "/?case="+step+"&lang="+(ru?"ru":"en")+"#capabilities";
}
export const GENESIS_MEMBERSHIP_TIERS=["FREE","PLUS","PRO","RESEARCH"] as const;
export type GenesisTier=typeof GENESIS_MEMBERSHIP_TIERS[number];
/** Owner-approved commercial target (2026-12-07), not current checkout or entitlement. */
export const GENESIS_PRICE_TARGETS:Readonly<Record<GenesisTier,number>>=Object.freeze({FREE:0,PLUS:19,PRO:49,RESEARCH:149});
export const GENESIS_HELIX_TARGET_MONTHLY_USD=499;
/** Owner-directed credit targets, not server-enforced balances or active entitlements. */
export const GENESIS_CREDIT_TARGETS:Readonly<Record<GenesisTier,number>>=Object.freeze({FREE:50,PLUS:3000,PRO:9000,RESEARCH:35000});
export function genesisMembershipStatus(tier:GenesisTier,enabled:readonly string[]|null):"PUBLIC"|"UNCONFIRMED"|"CHECKOUT_REPORTED"|"CLOSED"{
 if(tier==="FREE")return "PUBLIC";
 if(tier==="RESEARCH")return "CLOSED";
 if(enabled===null)return "UNCONFIRMED";
 return enabled.includes(tier)?"CHECKOUT_REPORTED":"CLOSED";
}
