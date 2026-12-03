// Read-only navigation of the currently admitted dialogue, not arbitrary as-of research.
export function timeMachineEntries(turns){
 if(!Array.isArray(turns)||turns.length>20)return [];
 return turns.flatMap((turn,index)=>{
  if(!turn||turn.pending||turn.error||!['BTCUSDT','ETHUSDT','SOLUSDT'].includes(turn.asset)||typeof turn.question!=='string'||!turn.question.trim()||typeof turn.reply?.answer!=='string'||!turn.reply.answer.trim()||!Array.isArray(turn.reply.evidence)||turn.reply.evidence.length<1||turn.reply.evidence.length>6)return [];
  return [{index,turn}];
 });
}
export function historicalDialogueSelection(turns,selection){
 if(!selection||!Number.isInteger(selection.index))return null;
 const entry=timeMachineEntries(turns).find(e=>e.index===selection.index&&e.turn===selection.turn);
 if(!entry)return null;
 // Never pass a later turn or a live financial reference into historical rendering.
 const {id,asset,locale,question,reply}=entry.turn;
 return {id,asset,locale,question,reply,archived:true};
}
