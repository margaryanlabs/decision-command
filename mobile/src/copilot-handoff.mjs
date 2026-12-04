// Decide only how to stage an unsent draft. Never send a request or grant access.
export function handoffDisposition({seed,appliedId,epoch,authorized,active,busy,historyOpen,listening,attachmentPending,question}){
 if(!seed||typeof seed.id!=="string"||!seed.id||seed.id===appliedId||epoch==null||seed.epoch!==epoch||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(seed.symbol)||typeof seed.question!=="string"||!seed.question.trim()||seed.question.length>1600)return "IGNORE";
 if(!authorized||!active||busy||historyOpen||listening||attachmentPending)return "WAIT";
 return typeof question==="string"&&question.trim()?"CONFIRM":"APPLY";
}

// Retain the original FOLLOW binding until the draft is explicitly replaced or successfully sent.
export function appliedFollowSeed(seed){return seed?.followBinding?seed:null}
export function boundDraftStatus({binding,epoch,symbol,validate}){
 if(binding===null||binding===undefined)return 'UNBOUND';
 if(binding.epoch!==epoch||binding.symbol!==symbol||typeof validate!=='function')return 'STALE';
 try{return validate(binding)===true?'CURRENT':'STALE'}catch{return 'STALE'}
}
