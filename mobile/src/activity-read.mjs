import {settleOnAbort} from "./abortable-request.mjs";
// Private notification read. The caller owns session identity and request admission.
export async function readActivity({auth,inboxReader,decodeActivity,args,candidate,signal,isCurrent}){
 const gate=()=>!isCurrent()?'superseded':signal.aborted?'cancelled':null;
 try{
 const initial=gate();if(initial)return {state:initial};
 const settled=await settleOnAbort(signal,async()=>{
  let denied=gate();if(denied)return {state:denied};
  const before=await auth.getUser(candidate.access_token);
  denied=gate();if(denied)return {state:denied};
  if(before.error||before.data?.user?.id!==candidate.user.id)return {state:'unavailable'};
  const result=await inboxReader(args,signal,candidate);
  denied=gate();if(denied)return {state:denied};
  const after=await auth.getUser(candidate.access_token);
  denied=gate();if(denied)return {state:denied};
  if(after.error||after.data?.user?.id!==candidate.user.id||result.error)return {state:'unavailable'};
  const page=decodeActivity(result.data);
  return page?{state:'received',page}:{state:'unavailable'};
 });
 // Preserve a completed cancellation; never return a late private receipt.
 if(settled?.state==='cancelled')return settled;
 const final=gate();return final?{state:final}:settled;
 }catch{return {state:gate()??'unavailable'}}
}
