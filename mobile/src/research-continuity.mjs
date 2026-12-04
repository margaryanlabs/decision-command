// Mobile continuation is an explicit, bounded reference to a previous question.
// The shared decoder validates the archive before this adapter restores pending state.
export function restoreArchiveState(raw,decoded){
 if(!Array.isArray(decoded)||!Array.isArray(raw?.turns)||raw.turns.length!==decoded.length)return null;
 const turns=[];
 for(let i=0;i<decoded.length;i++){
  const source=raw.turns[i],turn=decoded[i];
  if(!turn||!source||source.ordinal!==i+1||turn.id!==i+1||!["pending","complete","failed"].includes(source.state)||turn.archived!==true)return null;
  if(source.state==="complete"?!turn.reply:turn.reply!==null)return null;
  turns.push({...turn,pending:source.state==="pending",error:source.state==="failed"});
 }
 return {turns,pending:turns.some(t=>t.pending)};
}
export function continuationRequest({question,previous,follow,saved,prepare}){
 if(typeof question!=="string"||typeof prepare!=="function")return null;
 if(follow===true&&(typeof previous?.question!=="string"||!previous.question.trim()||!previous.reply||previous.pending||previous.error))return null;
 const combined=prepare(question,follow===true?previous.question:undefined);
 if(typeof combined!=="string")return null;
 // Saved mode sends only the current question: the server reconstructs the
 // previous question itself using the actor, conversation, symbol and locale.
 return {question:saved===true?question.trim():combined,includePrevious:saved===true&&follow===true};
}

// Opening a verified archive may replace only explicitly acknowledged local work.
export function archiveOpenDisposition({question,turns,attachmentPending,busy,online}){
 if(busy||online!==true||!Array.isArray(turns))return 'BLOCK';
 if(typeof question==='string'&&question.trim()||attachmentPending||turns.some(turn=>turn?.archived!==true))return 'CONFIRM';
 return 'OPEN';
}
