import {replaySession,describeFusion} from "../q010e/replay.mjs";
export function createObservation(symbol,session,{maxRecords=20000,maxBytes=64*1024*1024}={}){
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||typeof session!=="string"||!session||!Number.isSafeInteger(maxRecords)||maxRecords<1||maxRecords>20000||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>64*1024*1024)throw Error("INVALID_CONFIG");
 const records=[];let bytes=0,lastAt=0,reason=null,ended=false;
 const fail=r=>{reason=r;ended=true;return {ok:false,reason:r};};
 function append(kind,data,receivedAt){
 if(ended)return {ok:false,reason:reason??"ENDED"};
 if(!["snapshot","depth","aggTrade"].includes(kind)||!Number.isSafeInteger(receivedAt)||receivedAt<=0||receivedAt<lastAt||!data||typeof data!=="object")return fail("INVALID_RECORD");
 if(kind!=="snapshot"&&(data.s!==symbol||data.e!==(kind==="depth"?"depthUpdate":"aggTrade")||data.st!==1))return fail("STREAM_IDENTITY");
 const record={kind,symbol,session,receivedAt,data},line=JSON.stringify(record)+"\n";
 // JSON text consists of ASCII exchange payloads, reject unexpected Unicode rather than underestimate bytes.
 if(/[^\x00-\x7f]/.test(line))return fail("NON_ASCII_RECORD");
 if(records.length>=maxRecords||bytes+line.length>maxBytes)return fail("CAPTURE_LIMIT");
 records.push(JSON.parse(line));bytes+=line.length;lastAt=receivedAt;
 return {ok:true,line};
 }
 function finish(cause){
 if(!ended){ended=true;reason=cause;}
 const result=reason==="DURATION_LIMIT"?replaySession(records,symbol):null;
 const eligible=reason==="DURATION_LIMIT"&&result?.status==="RESEARCH_ONLY";
 return {reason,eligible,classification:eligible?"FORWARD_OBSERVATION_CANDIDATE":"QUARANTINED_SESSION",count:records.length,bytes,firstAt:records[0]?.receivedAt??null,lastAt:records.at(-1)?.receivedAt??null,replayStatus:result?.status??"NOT_RUN",replayReason:result?.reason??null,description:eligible?describeFusion(result):null,liveAuthorized:false,paperAuthorized:false};
 }
 return {append,finish,status:()=>({ended,reason,count:records.length,bytes})};
}
