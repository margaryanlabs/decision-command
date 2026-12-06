/** Read-only projection of the consumer wallet RPC. Never infer a grant. */
export type WalletView =
 | {version:"uhi-wallet-v1";state:"NOT_INITIALIZED";executionEnabled:false}
 | {version:"uhi-wallet-v1";state:"READY";available:number;held:number;executionEnabled:false};
const amount=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
export function decodeUhiWallet(input:unknown):WalletView|null{
 if(input===null)return {version:"uhi-wallet-v1",state:"NOT_INITIALIZED",executionEnabled:false};
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const r=input as Record<string,unknown>;
 if(Object.keys(r).length!==2||!Object.hasOwn(r,"available")||!Object.hasOwn(r,"held")||!amount(r["available"])||!amount(r["held"]))return null;
 return {version:"uhi-wallet-v1",state:"READY",available:r["available"],held:r["held"],executionEnabled:false};
}
export function validWalletRequest(input:unknown):boolean{
 return !!input&&typeof input==="object"&&!Array.isArray(input)&&Object.keys(input).length===0;
}
