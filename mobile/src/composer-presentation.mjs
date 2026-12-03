/** Presentation only: never hide a selected attachment that blocks text submission. */
export function attachmentPanelVisible(enabled,requested,status){
 return enabled===true&&(requested===true||status!=null);
}
export function voiceNoticeVisible(enabled,state){
 return enabled===true&&typeof state==='string'&&state!=='idle';
}
