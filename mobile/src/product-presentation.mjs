// Presentation routing only. No quotes, entitlements or execution authorization.
const companyKinds=new Set(["equity","depositary_receipt"]);
const registryKinds=new Set(["etf","exchange_traded_product","fx_pair","cash_index","spot_reference","commodity_reference","crypto_spot"]);
export function instrumentRoom(kind){
 return companyKinds.has(kind)?"invest":registryKinds.has(kind)?"instrument":null;
}
export function membershipPresentation(identity,now=Date.now()){
 const status=identity?.status;
 if(status?.state==="disabled")return {state:"disabled",tier:null,expiresAt:null};
 if(status?.state!=="verified")return {state:"signed-out",tier:null,expiresAt:null};
 const m=status.membership;
 if(m?.state!=="verified"||!["FREE","PLUS","PRO"].includes(m.tier)||!Number.isFinite(now))return {state:"unavailable",tier:null,expiresAt:null};
 if(m.tier==="FREE")return m.expiresAt==null?{state:"verified",tier:"FREE",expiresAt:null}:{state:"unavailable",tier:null,expiresAt:null};
 const end=typeof m.expiresAt==="string"?Date.parse(m.expiresAt):NaN;
 if(!Number.isFinite(end)||end<=now)return {state:"unavailable",tier:null,expiresAt:null};
 return {state:"verified",tier:m.tier,expiresAt:m.expiresAt};
}
export function catalogPresentation(status,observed,now=Date.now()){
 if(status==="loading")return "loading";
 if(status==="cancelled"||status==="timeout")return Number.isFinite(observed)&&Number.isFinite(now)&&observed<=now?"retained":status;
 if(status==="idle")return "idle";
 if(status!=="ready"&&status!=="partial")return observed?"retained":"unavailable";
 if(!Number.isFinite(observed)||!Number.isFinite(now)||observed>now)return "unavailable";
 return now-observed>300000?"stale":status==="partial"?"partial":"received";
}

// A missing catalogue is not an empty market; these labels describe the request, not coverage.
export function marketCatalogEmptyState({status,hasCatalog,category,query}){
 if(status==='loading')return 'loading';
 if(!hasCatalog)return status==='timeout'?'timeout':status==='cancelled'?'cancelled':status==='idle'?'idle':'unavailable';
 if(category==='watch'&&!(typeof query==='string'&&query.trim()))return 'watch';
 return 'no-match';
}
