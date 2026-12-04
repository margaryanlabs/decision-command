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

// A read-only snapshot belongs to one identity epoch, never the next signed-in owner.
export function currentWalletSnapshot(snapshot,epoch,admitted){
 return admitted===true&&Number.isSafeInteger(epoch)&&snapshot?.epoch===epoch?snapshot.view??null:null;
}
export function walletResponseView(response){
 if(response?.state==='received')return decodeWalletView(response.data)??{state:'unavailable'};
 if(response?.state==='wallet-closed')return {state:'closed'};
 if(response?.state==='busy')return {state:'busy'};
 return {state:'unavailable'};
}
