import {verifyChartsOwner} from "../veto-charts-billing.server";
import {botStatus, db, env, rate, reply, telegram, TelegramError} from "./platform.server";
import {categories, digest, html, object, text, UUID} from "./protocol";
import {tonMarket} from "./ton.server";
import {refundStars} from "./stars.server";

const channel=()=>env("VETO_TELEGRAM_CHANNEL_ID");
export const channelEnabled=()=>/^-100\d{6,16}$/.test(channel())&&env("VETO_TELEGRAM_CHANNEL_PUBLISH")==="true";
const publicHosts=new Set(["www.federalreserve.gov","www.bls.gov","www.sec.gov","www.ecb.europa.eu",
  "www.bea.gov","www.bis.org","docs.ton.org","core.telegram.org","www.coingecko.com","github.com"]);
function sources(raw:unknown){
  if(!Array.isArray(raw)||raw.length<1||raw.length>5)return null;
  try{
    const urls=raw.map(item=>new URL(String(item)));
    if(urls.some(u=>u.protocol!=="https:"||u.username||u.password||u.port||u.href.length>350||
      !publicHosts.has(u.hostname)||(u.hostname==="github.com"&&u.pathname!=="/margaryanlabs")))return null;
    return [...new Set(urls.map(u=>u.href))];
  }catch{return null;}
}
export async function channelCandidate(u:Record<string,unknown>){
  const chat=object(u["chat"]), member=object(u["new_chat_member"]),chatId=chat["id"];
  if(chat["type"]!=="channel"||typeof chatId!=="number"||!Number.isSafeInteger(chatId)||chatId>=0)return;
  const bot=object(member["user"]);
  if(String(bot["id"])!==env("VETO_TELEGRAM_BOT_TOKEN").split(":")[0])return;
  const result=await db().from("vc_telegram_channel_candidates").upsert({chat_id:chatId,
    username:text(chat["username"],64)||null,title:text(chat["title"],128)||"Channel",
    can_post:member["status"]==="administrator"&&member["can_post_messages"]===true,
    observed_at:new Date().toISOString()});
  if(result.error)throw new Error("CHANNEL_UNAVAILABLE");
}
export async function admin(request:Request,body:Record<string,unknown>){
  const owner=await verifyChartsOwner(request);
  if(!owner||!env("VETO_TELEGRAM_EDITOR_IDS").split(",").map(x=>x.trim().toLowerCase()).includes(owner.id.toLowerCase()))
    return reply({code:"EDITOR_ACCESS_REQUIRED"},403);
  if(!await rate("editor",owner.id,45,60))return reply({code:"RATE_LIMIT"},429);
  const dbx=db();
  const action=body["action"], editorial=dbx.from("vc_telegram_editorial");
  if(action==="admin-list"){
    const [posts,jobs,channels,status,revenue,wallets]=await Promise.all([
      editorial.select("*").order("updated_at",{ascending:false}).limit(40),
      dbx.from("vc_telegram_jobs").select("kind,state,result_code,attempts,completed_at").order("id",{ascending:false}).limit(30),
      dbx.from("vc_telegram_channel_candidates").select("*").order("observed_at",{ascending:false}).limit(15),
      botStatus().catch(()=>null),
      telegram("getMyStarBalance").then(object).catch(()=>null),
      dbx.from("vc_telegram_wallets").select("telegram_id",{count:"exact",head:true}),
    ]);
    if(posts.error||jobs.error||channels.error||wallets.error)throw new Error("EDITORIAL_UNAVAILABLE");
    return reply({posts:posts.data,jobs:jobs.data,channels:channels.data,status,
      channelEnabled:channelEnabled(),channelId:channel()||null,
      starsBalance:revenue?.["amount"]??null,verifiedWallets:wallets.count,
      categories});
  }
  if(action==="admin-market-draft"){
    const market=await tonMarket(), first=market?.points[0], last=market?.points.at(-1);
    if(!first||!last||Date.now()-last[0]>1_800_000||last[0]-first[0]<20*3_600_000)
      return reply({code:"MARKET_SOURCE_UNAVAILABLE"},503);
    const percentage=(last[1]-first[1])/first[1]*100;
    const title="TON Market Briefing";
    const observed=new Date(last[0]).toISOString();
    const content=`CoinGecko observed TON at $${last[1].toFixed(4)} USD at ${observed}. The change across the available observations was ${percentage.toFixed(2)}%. This price series describes past market activity.`;
    const submitted=await editorial.insert({category:"market-briefing",title,body:content,
      sources:["https://www.coingecko.com/en/coins/toncoin"],observed_at:observed,created_by:owner.id,
      fingerprint:digest("ton-brief:"+last[0])}).select("id").maybeSingle();
    if(submitted.error?.code==="23505")return reply({code:"DUPLICATE_POST"},409);
    if(submitted.error)throw new Error("EDITORIAL_UNAVAILABLE");
    return reply({id:submitted.data?.id});
  }
  const postId=text(body["id"],40);
  if(action==="admin-save"){
    const category=text(body["category"],40),title=text(body["title"],141),article=text(body["body"],2601);
    const cites=sources(body["sources"]),observed=text(body["observedAt"],50);
    if(!categories.includes(category as typeof categories[number])||!title||title.length>140||!article||article.length>2600||
      !cites||!Number.isFinite(Date.parse(observed))||Date.parse(observed)>Date.now()+60_000||
      /https?:\/\/|t\.me\//i.test(article+" "+title))return reply({code:"INVALID_DRAFT"},422);
    const content={category,title,body:article,sources:cites,observed_at:new Date(observed).toISOString(),
      fingerprint:digest((title+"\n"+article).normalize("NFKC").toLowerCase().replace(/\s+/g," ")),
      updated_at:new Date().toISOString()};
    const r=await (UUID.test(postId)?editorial.update(content).eq("id",postId).eq("state","draft"):
      editorial.insert({...content,created_by:owner.id})).select("id").maybeSingle();
    if(r.error?.code==="23505")return reply({code:"DUPLICATE_POST"},409);
    if(r.error)throw new Error("EDITORIAL_UNAVAILABLE");
    return r.data?reply({id:r.data.id}):reply({code:"DRAFT_NOT_EDITABLE"},409);
  }
  if(action==="admin-refund"){
    const charge=text(body["chargeId"],255);
    const done=UUID.test(postId)&&charge&&body["confirmed"]===true&&await refundStars(postId,charge);
    if(!done)return reply({code:"REFUND_UNAVAILABLE"},409);
    const r=await dbx.from("vc_telegram_audit").insert({owner_id:owner.id,operation:"stars_refund"});
    if(r.error)throw new Error("AUDIT_UNAVAILABLE");
    return reply({ok:true});
  }
  const type=text(action).replace(/^admin-/,"");
  if(!UUID.test(postId)||!["approve","reject","archive","schedule"].includes(type))return reply({code:"INVALID_ACTION"},400);
  const at=text(body["scheduledAt"],50);
  if(type==="schedule"&&(!channelEnabled()||!Number.isFinite(Date.parse(at))))return reply({code:"PUBLISHING_IS_PAUSED"},409);
  const {data,error}=await dbx.rpc("vc_telegram_channel_transition",{p_id:postId,p_actor:owner.id,
    p_action:type,p_at:type==="schedule"?new Date(at).toISOString():null});
  if(error)throw new Error("EDITORIAL_UNAVAILABLE");
  return data==="ok"?reply({ok:true}):reply({code:"EDITORIAL_CONFLICT"},409);
}
export async function publication(id:string){
  if(!channelEnabled())return {state:"queued",delay:120,code:"PUBLISHING_PAUSED"};
  const editor=db().from("vc_telegram_editorial");
  const r=await editor.update({state:"publishing",updated_at:new Date().toISOString()}).eq("id",id)
    .eq("state","scheduled").select("title,body,category,sources,observed_at,approved_by").maybeSingle();
  if(r.error)throw new Error("EDITORIAL_UNAVAILABLE");
  const post=r.data;
  if(!post?.approved_by)return {state:"completed",code:"POST_NOT_APPROVED"};
  const channelId=channel();
  const configured=await db().from("vc_telegram_channel_candidates").select("can_post").eq("chat_id",channelId).maybeSingle();
  if(configured.error||configured.data?.can_post!==true){
    await editor.update({state:"scheduled"}).eq("id",id).eq("state","publishing");
    return {state:"queued",delay:180,code:"CHANNEL_PERMISSION_UNVERIFIED"};
  }
  if(!await rate("channel-publish",channelId,1,900)){
    await editor.update({state:"scheduled"}).eq("id",id).eq("state","publishing");
    return {state:"queued",delay:900,code:"CHANNEL_RATE_LIMIT"};
  }
  try {
    const lines=(post.sources as string[]).map((url,i)=>`<a href="${html(url)}">Source ${i+1}</a>`).join(" · ");
    const message=object(await telegram("sendMessage",{chat_id:channelId,parse_mode:"HTML",
      text:`<b>${html(post.title)}</b>\n\n${html(post.body)}\n\n${lines}\n${html(post.observed_at)}\n#${html(String(post.category).replaceAll("-","_"))}`,
      link_preview_options:{is_disabled:true}}));
    if(!Number.isSafeInteger(message["message_id"]))throw new Error("DELIVERY_RECEIPT_MISSING");
    const sent=await editor.update({state:"published",published_at:new Date().toISOString(),
      telegram_message_id:message["message_id"]}).eq("id",id).eq("state","publishing");
    if(sent.error)throw new Error("DELIVERY_RECEIPT_UNAVAILABLE");
    return {state:"completed",code:"PUBLISHED"};
  }catch(error){
    const e=error instanceof TelegramError?error:null;
    const state=e?.status===429?"queued":!e||e.unknownDelivery?"uncertain":"failed";
    const result=await editor.update({state:state==="queued"?"scheduled":state}).eq("id",id).eq("state","publishing");
    if(result.error)throw new Error("EDITORIAL_RESULT_UNAVAILABLE");
    return {state,delay:e?.delay??0,code:e?.message??"DELIVERY_UNCERTAIN"};
  }
}
