// Decide only how to stage an unsent draft. Never send a request or grant access.
export function handoffDisposition({seed,appliedId,epoch,authorized,active,busy,historyOpen,listening,attachmentPending,question}){
 if(!seed||typeof seed.id!=="string"||!seed.id||seed.id===appliedId||epoch==null||seed.epoch!==epoch||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(seed.symbol)||typeof seed.question!=="string"||!seed.question.trim()||seed.question.length>1600)return "IGNORE";
 if(!authorized||!active||busy||historyOpen||listening||attachmentPending)return "WAIT";
 return typeof question==="string"&&question.trim()?"CONFIRM":"APPLY";
}
