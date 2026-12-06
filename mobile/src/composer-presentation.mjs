/** Presentation only: never hide a selected attachment that blocks text submission. */
export function attachmentPanelVisible(enabled,requested,status){
 return enabled===true&&(requested===true||status!=null);
}
export function voiceNoticeVisible(enabled,state){
 return enabled===true&&typeof state==='string'&&state!=='idle';
}

// Local-only presentation policy. A server archive is never deleted by starting a new dialogue.
export function newDialogueDisposition({question,turns,attachmentPending,archiveUncertain,planResult,listening,busy,authorized}){
 if(authorized!==true||busy||!Array.isArray(turns))return 'BLOCK';
 if((typeof question==='string'&&question.trim())||attachmentPending||archiveUncertain||planResult||listening||turns.some(t=>t?.archived!==true))return 'CONFIRM';
 return 'RESET';
}
export function composerRows(question,expanded){
 if(expanded===true)return 5;
 return typeof question==='string'&&(question.includes('\n')||question.length>60)?2:1;
}
export function draftLimitNotice(question){return typeof question==='string'&&question.length>=1440?Math.min(1600,question.length):null}
