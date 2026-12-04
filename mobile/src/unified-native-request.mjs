// Separate, default-off stateless consumer action. No fallback or automatic retry.
import {prepareUnifiedPreview,decodeUnifiedPreview} from './unified-native-preview.mjs';
export async function requestUnifiedNative({enabled,authorized,isCurrent,send,input,signal,decodeReply}){
 if(enabled!==true)return {state:'unified-closed'};
 if(authorized!==true||typeof isCurrent!=='function'||!isCurrent())return {state:'restricted'};
 if(signal?.aborted)return {state:'cancelled'};
 const request=prepareUnifiedPreview(input);
 if(!request||typeof send!=='function'||typeof decodeReply!=='function')return {state:'rejected'};
 // Capture the immutable current-turn scope before sending.
 Object.freeze(request.payload);Object.freeze(request);
 try{
  const result=await send(request.action,request.payload,signal);
  if(signal?.aborted)return {state:'cancelled'};
  if(!isCurrent())return {state:'superseded'};
  if(result?.state!=='received')return {state:['unified-closed','signed-out','restricted','busy','cancelled','superseded','limited','invalid-request','rejected','unavailable'].includes(result?.state)?result.state:'unavailable'};
  const receipt=decodeUnifiedPreview(result.data,request,decodeReply);
  if(signal?.aborted)return {state:'cancelled'};
  if(!isCurrent())return {state:'superseded'};
  return receipt?{state:'received',receipt}:{state:'invalid-receipt'};
 }catch{return {state:signal?.aborted?'cancelled':!isCurrent()?'superseded':'unavailable'}}
}
