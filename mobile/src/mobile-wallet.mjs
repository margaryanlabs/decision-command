// Strict client projection of UHI-006D. No inferred balance, no spend authority.
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const amount=v=>Number.isSafeInteger(v)&&v>=0;
export function decodeWalletView(x){
 if(x?.version!=='uhi-wallet-v1'||x.executionEnabled!==false)return null;
 if(x.state==='NOT_INITIALIZED'&&exact(x,['version','state','executionEnabled']))return {state:'not-initialized',available:null,held:null,canSpend:false};
 if(x.state==='READY'&&exact(x,['version','state','available','held','executionEnabled'])&&amount(x.available)&&amount(x.held))return {state:'ready',available:x.available,held:x.held,canSpend:false};
 return null;
}
export function walletAdmission(enabled,identity,active){return enabled===true&&active===true&&identity?.status?.state==='verified'&&identity.status.ai==='authorized';}
