import {listProspectiveChartReceipts,readOwnedChartDecisionEvidence} from "@/lib/chart-prospective-memory.server";
import {telegramMarketResponse} from "@/lib/telegram/markets.server";
import {createFileRoute} from "@tanstack/react-router";
import {readSmallBody} from "@/lib/veto-charts-request-body";
import {askVeto,membershipOverview,paperInbox,paperOverview,paperRisk} from "@/lib/telegram/data.server";
import {admin} from "@/lib/telegram/editorial.server";
import {clearCookie,session,signIn,webApproval} from "@/lib/telegram/identity.server";
import {db,rate,ready,reply,sameOrigin} from "@/lib/telegram/platform.server";
import {digest,language,object,preferences,secret,text,UUID} from "@/lib/telegram/protocol";
import {cancelStars,invoice,starsCatalog,starsHistory} from "@/lib/telegram/stars.server";
import {tonAction,tonEnabled,tonMarket} from "@/lib/telegram/ton.server";

const now=()=>new Date().toISOString();
async function handle(request:Request,body:Record<string,unknown>){
  const action=text(body["action"],40);
  if(action==="signin")return signIn(request,body);
  if(action.startsWith("web-")&&["web-status","web-approve","web-unlink"].includes(action))return webApproval(request,body);
  if(action.startsWith("admin-"))return admin(request,body);
  const auth=await session(request);
  if(!auth)return reply({code:"REOPEN_TELEGRAM"},401);
  const {identity,hash}=auth, {telegram_id:tid,owner_id:owner}=identity;
  if(!await rate("app",tid,60,60))return reply({code:"RATE_LIMIT"},429);
  if(action==="signout"){
    const {error}=await db().from("vc_telegram_sessions").delete().eq("token_hash",hash);
    if(error)throw new Error("STORAGE");
    return reply({ok:true},200,{"Set-Cookie":clearCookie});
  }
  if(action==="locale"){
    const {error}=await db().from("vc_telegram_identities").update({locale:language(body["locale"])}).eq("telegram_id",tid);
    if(error)throw new Error("STORAGE");
    return reply({ok:true});
  }
  if(action==="state"){
    const {data,error}=await db().from("vc_telegram_links").select("approved_owner")
      .eq("telegram_id",tid).eq("session_hash",hash).gt("expires_at",now()).maybeSingle();
    if(error)throw new Error("STORAGE");
    return reply({linked:!!owner,pending:!!data,approved:!!data?.approved_owner,locale:identity.locale,
      botAvailable:identity.bot_available,preferences:identity.preferences,
      ton:tonEnabled(),products:owner?starsCatalog():[]});
  }
  if(action==="link"){
    if(owner||!await rate("link",tid,4,600))return reply({code:"LINK_UNAVAILABLE"},409);
    const code=Buffer.from(secret(),"base64url").subarray(0,10).toString("hex").toUpperCase()
      .replace(/0/g,"G").replace(/1/g,"H").slice(0,16);
    const {error}=await db().from("vc_telegram_links").upsert({telegram_id:tid,session_hash:hash,
      code_hash:digest(code),approved_owner:null,expires_at:new Date(Date.now()+600_000).toISOString()},
      {onConflict:"telegram_id"});
    if(error)throw new Error("STORAGE");
    return reply({code});
  }
  if(action==="link-confirm"){
    const {data,error}=await db().rpc("vc_telegram_link_finish",{p_id:tid,p_session:hash});
    if(error)throw new Error("STORAGE");
    return data===true?reply({ok:true}):reply({code:"LINK_AWAITING_APPROVAL"},409);
  }
  if(action==="market"){
    const snapshot=await tonMarket();
    return reply({market:snapshot?{symbol:"TON/USD",source:"CoinGecko",stale:Date.now()-snapshot.loaded>=600_000,...snapshot}:null});
  }
  if(!owner)return reply({code:"VETO_LINK_REQUIRED"},403);
  if(action==="unlink"){
    const {error}=await db().rpc("vc_telegram_unlink",{p_owner:owner});
    if(error)throw new Error("STORAGE");
    return reply({ok:true},200,{"Set-Cookie":clearCookie});
  }
  if(action==="notifications"){
    const next=preferences(body["preferences"]);
    if(!next)return reply({code:"INVALID_PREFERENCES"},422);
    const {error}=await db().from("vc_telegram_identities").update({preferences:next}).eq("telegram_id",tid).eq("owner_id",owner);
    if(error)throw new Error("STORAGE");
    return reply({ok:true,preferences:next});
  }
  if(action==="paper")return reply(await paperOverview(owner,body["days"]===7?7:1));
  if(action==="paper-risk")return reply({mandates:await paperRisk(owner)});
  if(action==="paper-inbox")return reply(await paperInbox(owner,tid));
  if(action==="paper-inbox-read"){
    const {error}=await db().from("vc_telegram_identities").update({paper_inbox_read_at:now()})
      .eq("telegram_id",tid).eq("owner_id",owner);
    if(error)throw new Error("PAPER_INBOX_UNAVAILABLE");
    return reply({ok:true});
  }
  if(action==="memory"){
    const result=await listProspectiveChartReceipts(owner);
    if(result.status!=="OK")return reply({code:result.status},503);
    return reply({receipts:result.receipts});
  }
  if(action==="memory-evidence"){
    const receipt=text(body["id"],40);
    if(!UUID.test(receipt))return reply({code:"RECEIPT_NOT_FOUND"},404);
    const evidence=await readOwnedChartDecisionEvidence(owner,receipt);
    return evidence.status==="OK"?reply(evidence):
      reply({code:evidence.status},evidence.status==="NOT_FOUND"?404:503);
  }
  if(action==="ask"){
    if(!await rate("assist",tid,8,60))return reply({code:"RATE_LIMIT"},429);
    const question=text(body["question"],800);
    const hash=text(body["hash"],65);
    return question?reply(await askVeto(owner,question,identity.locale,/^[a-f0-9]{64}$/.test(hash)?hash:undefined)):reply({code:"QUESTION_REQUIRED"},422);
  }
  if(action==="membership")return reply({...await membershipOverview(owner),products:starsCatalog(),history:await starsHistory(owner)});
  if(action==="stars-invoice"){
    if(!await rate("stars-invoice",tid,4,600))return reply({code:"RATE_LIMIT"},429);
    return invoice(identity,body["plan"]);
  }
  if(action==="stars-cancel")return cancelStars(identity,body["id"]);
  if(["ton-nonce","ton-verify","ton-wallet","ton-disconnect"].includes(action)){
    if(!await rate("ton:"+action,tid,12,60))return reply({code:"RATE_LIMIT"},429);
    return tonAction(identity,hash,action,object(body["wallet"]));
  }
  return reply({code:"UNKNOWN_ACTION"},404);
}
export const Route=createFileRoute("/api/veto-telegram")({server:{handlers:{GET:({request})=>telegramMarketResponse(request),POST:async({request})=>{
  if(!ready())return reply({code:"TELEGRAM_UNAVAILABLE"},503);
  if(!sameOrigin(request))return reply({code:"FORBIDDEN"},403);
  if(request.headers.get("Content-Type")?.split(";")[0]?.trim()!=="application/json")return reply({code:"INVALID_REQUEST"},415);
  const body=await readSmallBody(request,24576);
  if(!body)return reply({code:"INVALID_REQUEST"},400);
  try{return await handle(request,body);}
  catch{return reply({code:"TEMPORARILY_UNAVAILABLE"},503);}
}}}});
