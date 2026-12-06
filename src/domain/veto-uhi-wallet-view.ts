import {decodeUhiWallet,type WalletView} from "./veto-uhi-wallet.ts";
/** Browser accepts only the read-only projection, never a provider or execution grant. */
export function readWalletView(value:unknown):WalletView|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const r=value as Record<string,unknown>;
 if(r["version"]!=="uhi-wallet-v1"||r["executionEnabled"]!==false)return null;
 if(r["state"]==="NOT_INITIALIZED"&&Object.keys(r).length===3)return decodeUhiWallet(null);
 if(r["state"]==="READY"&&Object.keys(r).length===5)return decodeUhiWallet({available:r["available"],held:r["held"]});
 return null;
}
export const UHI_MODE_PREVIEW=["Pulse","Core","Apex","Sigma"] as const;
export const UHI_DEPTH_PREVIEW=["Auto","Instant","Medium","High","Extra High","Max"] as const;
