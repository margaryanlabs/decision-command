export type EyeJointDown={count:number;frequency:number};
/** Descriptive simultaneous negative hourly returns, not a probability forecast. */
export function eyeJointDown(pairs:readonly (readonly [number,number])[],hours:24|168):EyeJointDown|null{
 if(pairs.length<hours)return null;
 const window=pairs.slice(-hours);
 if(window.some(([a,b])=>!Number.isFinite(a)||!Number.isFinite(b)))return null;
 const count=window.filter(([a,b])=>a<0&&b<0).length;
 return {count,frequency:count/hours};
}
/** Optional legacy metadata; if present it must describe a complete window. */
export function validEyeJointDown(raw:unknown,hours:number,complete:boolean):boolean{
 if(raw===undefined)return true;
 if(!complete||!raw||typeof raw!=="object"||Array.isArray(raw))return false;
 const v=raw as Record<string,unknown>,count=v["count"],frequency=v["frequency"];
 return typeof count==="number"&&Number.isSafeInteger(count)&&count>=0&&count<=hours&&typeof frequency==="number"&&Number.isFinite(frequency)&&frequency===count/hours;
}
