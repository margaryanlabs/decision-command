/** Presentation only. Never upgrade receipt authority or interpret an answer
 * as verified just because a request completed. IDs are stable per mounted
 * transcript; the caller owns the authenticated receipt admission. */
export function nextEvidenceReveal(previous,current,{contextKey,owner,visible,ready,replaying}){
 if(!visible||!ready||replaying)return null;
 const prior=new Map(previous.map(turn=>[turn.id,turn.phase]));
 for(let i=current.length-1;i>=0;i--){
  const turn=current[i];
  if(turn.answer.contextKey!==contextKey||(turn.fusionOwner!==undefined&&turn.fusionOwner!==owner))continue;
  if(turn.phase!=="LOCAL"&&turn.phase!=="RECEIVED")continue;
  if(!Array.isArray(turn.answer.evidence)||!turn.answer.evidence.length)continue;
  const old=prior.get(turn.id);
  if(old===undefined&&turn.phase==="LOCAL")return turn.id;
  if(old==="PENDING"&&turn.phase==="RECEIVED")return turn.id;
 }
 return null;
}
