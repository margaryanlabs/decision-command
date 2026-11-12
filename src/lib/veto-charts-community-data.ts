/**
 * VETO Charts consumer-only Community access.
 *
 * Uses the existing Charts publishable-key Supabase singleton. This module does
 * not import institutional clients, privileged secrets or Paper Bot storage.
 * Database RLS is the authorization authority; client guards are UX only.
 */
import type { User } from "@supabase/supabase-js";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import {normalizeCommunityTags,type CommunityResearchTag} from "@/lib/veto-community-research-tags";

export type CommunityClient = NonNullable<ReturnType<typeof vetoChartsSupabase>>;
export type CommunityDirection = "long" | "short" | "neutral";
export type CommunityTimeframe = "15m" | "1h" | "4h" | "1d";

export type CommunityIdeaRow = {
  id: string;
  author_id: string;
  symbol: string;
  timeframe: CommunityTimeframe;
  direction: CommunityDirection;
  title: string;
  thesis: string;
  invalidation: string;
  research_tags:CommunityResearchTag[];
  status: "published" | "hidden" | "removed";
  created_at: string;
};
export type CommunityProfileRow = {
  user_id: string;
  display_name: string;
  bio: string;
  locale: "ru" | "en";
};
export type CommunityCommentRow = {
  id: string;
  idea_id: string;
  author_id: string;
  body: string;
  parent_id: string | null;
  created_at: string;
};

// Never disclose Auth email or full-name metadata to other traders by default.
const safeName = (user:User):string => "VETO Member "+user.id.slice(0,5).toUpperCase();
const cleanError = (error: {message:string} | null, fallback:string) =>
  new Error(error?.message || fallback);

export function chartsCommunityClient():CommunityClient | null {
  return vetoChartsSupabase();
}

export async function ensureChartsCommunityProfile(
  client:CommunityClient,user:User,locale:"ru"|"en",
):Promise<void> {
  const {error} = await client.from("vc_community_profiles").upsert({
    user_id:user.id, display_name:safeName(user), locale,
  },{onConflict:"user_id",ignoreDuplicates:true});
  if(error)throw cleanError(error,"Unable to initialize community profile");
}

export async function readCommunityFeed(
  client:CommunityClient, limit=30,
):Promise<{ideas:CommunityIdeaRow[];profiles:Record<string,CommunityProfileRow>}> {
  const {data,error} = await client.from("vc_community_ideas")
    .select("id,author_id,symbol,timeframe,direction,title,thesis,invalidation,research_tags,status,created_at")
    .eq("status","published").order("created_at",{ascending:false})
    .limit(Math.min(Math.max(1,limit),50));
  if(error)throw cleanError(error,"Unable to read community ideas");
  const ideas=(data||[]) as CommunityIdeaRow[];
  const authorIds=Array.from(new Set(ideas.map(idea=>idea.author_id)));
  if(!authorIds.length)return {ideas,profiles:{}};
  const {data:people,error:profilesError} = await client.from("vc_community_profiles")
    .select("user_id,display_name,bio,locale").in("user_id",authorIds);
  if(profilesError)throw cleanError(profilesError,"Unable to read community authors");
  return {ideas,profiles:Object.fromEntries(
    ((people||[]) as CommunityProfileRow[]).map(profile=>[profile.user_id,profile]),
  )};
}

export async function readCommunityComments(
  client:CommunityClient, ideaId:string,
):Promise<{comments:CommunityCommentRow[];profiles:Record<string,CommunityProfileRow>}>{
  const {data,error}=await client.from("vc_community_comments")
    .select("id,idea_id,author_id,body,parent_id,created_at").eq("idea_id",ideaId)
    .eq("status","published").order("created_at",{ascending:true}).limit(150);
  if(error)throw cleanError(error,"Unable to read comments");
  const comments=(data||[]) as CommunityCommentRow[];
  const authorIds=Array.from(new Set(comments.map(c=>c.author_id)));
  if(!authorIds.length)return {comments,profiles:{}};
  const {data:people,error:profilesError}=await client.from("vc_community_profiles")
    .select("user_id,display_name,bio,locale").in("user_id",authorIds);
  if(profilesError)throw cleanError(profilesError,"Unable to read comment authors");
  return {comments,profiles:Object.fromEntries(
    ((people||[]) as CommunityProfileRow[]).map(p=>[p.user_id,p]),
  )};
}

export async function readCommunityUserState(
  client:CommunityClient,userId:string,
):Promise<{bookmarks:string[];reactions:string[];follows:string[]}>{
  const [saved,liked,followed]=await Promise.all([
    client.from("vc_community_bookmarks").select("idea_id").eq("user_id",userId),
    client.from("vc_community_reactions").select("idea_id").eq("user_id",userId),
    client.from("vc_community_follows").select("following_id").eq("follower_id",userId),
  ]);
  if(saved.error || liked.error || followed.error){
    throw cleanError(saved.error || liked.error || followed.error,"Unable to load member state");
  }
  return {
    bookmarks:(saved.data||[]).map(row=>row.idea_id as string),
    reactions:(liked.data||[]).map(row=>row.idea_id as string),
    follows:(followed.data||[]).map(row=>row.following_id as string),
  };
}

export async function createCommunityIdea(
  client:CommunityClient,userId:string,fields:{
    symbol:string;timeframe:CommunityTimeframe;direction:CommunityDirection;
    title:string;thesis:string;invalidation:string;researchTags:CommunityResearchTag[];
  },
):Promise<CommunityIdeaRow> {
  const {data,error}=await client.from("vc_community_ideas").insert({
    author_id:userId,symbol:fields.symbol,timeframe:fields.timeframe,
    direction:fields.direction,title:fields.title.trim(),thesis:fields.thesis.trim(),
    invalidation:fields.invalidation.trim(),research_tags:normalizeCommunityTags(fields.researchTags),
  }).select("id,author_id,symbol,timeframe,direction,title,thesis,invalidation,research_tags,status,created_at").single();
  if(error||!data)throw cleanError(error,"Unable to publish idea");
  return data as CommunityIdeaRow;
}

export async function createCommunityComment(
  client:CommunityClient,userId:string,ideaId:string,body:string,parentId:string|null=null,
):Promise<CommunityCommentRow>{
  const {data,error}=await client.from("vc_community_comments").insert({
    author_id:userId,idea_id:ideaId,body:body.trim(),
    ...(parentId ? {parent_id:parentId} : {}),
  }).select("id,idea_id,author_id,body,parent_id,created_at").single();
  if(error||!data)throw cleanError(error,"Unable to add comment");
  return data as CommunityCommentRow;
}

export async function toggleCommunityRelation(
  client:CommunityClient,
  table:"vc_community_bookmarks"|"vc_community_reactions"|"vc_community_follows",
  principalId:string,targetId:string,previouslyActive:boolean,
):Promise<void>{
  if(table==="vc_community_follows"){
    const {error}=previouslyActive
      ? await client.from("vc_community_follows").delete()
          .eq("follower_id",principalId).eq("following_id",targetId)
      : await client.from("vc_community_follows").insert({
          follower_id:principalId,following_id:targetId,
        });
    if(error)throw cleanError(error,"Unable to save follow");
    return;
  }
  if(table==="vc_community_bookmarks"){
    const {error}=previouslyActive
      ? await client.from("vc_community_bookmarks").delete()
          .eq("user_id",principalId).eq("idea_id",targetId)
      : await client.from("vc_community_bookmarks").insert({
          user_id:principalId,idea_id:targetId,
        });
    if(error)throw cleanError(error,"Unable to save bookmark");
    return;
  }
  const {error}=previouslyActive
    ? await client.from("vc_community_reactions").delete()
        .eq("user_id",principalId).eq("idea_id",targetId)
    : await client.from("vc_community_reactions").insert({
        user_id:principalId,idea_id:targetId,
      });
  if(error)throw cleanError(error,"Unable to save reaction");
}

export async function reportCommunityIdea(
  client:CommunityClient,userId:string,ideaId:string,reason:string,
):Promise<void>{
  const {error}=await client.from("vc_community_reports").insert({
    reporter_id:userId,idea_id:ideaId,reason:reason.trim(),
  });
  if(error)throw cleanError(error,"Unable to submit report");
}

export async function readCommunityProfile(
  client:CommunityClient,userId:string,
):Promise<CommunityProfileRow|null>{
  const {data,error}=await client.from("vc_community_profiles")
    .select("user_id,display_name,bio,locale").eq("user_id",userId).maybeSingle();
  if(error)throw cleanError(error,"Unable to read community profile");
  return (data||null) as CommunityProfileRow|null;
}

export async function updateCommunityProfile(
  client:CommunityClient,userId:string,displayName:string,bio:string,
):Promise<CommunityProfileRow>{
  const cleanName=displayName.trim();
  if(cleanName.length<2||cleanName.length>48||bio.length>300){
    throw new Error("PROFILE_INPUT_INVALID");
  }
  const {data,error}=await client.from("vc_community_profiles")
    .update({display_name:cleanName,bio:bio.trim()})
    .eq("user_id",userId).select("user_id,display_name,bio,locale").single();
  if(error||!data)throw cleanError(error,"Unable to update community profile");
  return data as CommunityProfileRow;
}

export async function readCommunityIdea(
  client:CommunityClient,id:string,
):Promise<{idea:CommunityIdeaRow;profile:CommunityProfileRow|null}|null>{
  const {data,error}=await client.from("vc_community_ideas")
    .select("id,author_id,symbol,timeframe,direction,title,thesis,invalidation,research_tags,status,created_at")
    .eq("id",id).eq("status","published").maybeSingle();
  if(error)throw cleanError(error,"Unable to read idea");
  if(!data)return null;
  const idea=data as CommunityIdeaRow;
  const profile=await readCommunityProfile(client,idea.author_id);
  return {idea,profile};
}

/** Private bucket, expiring public URLs for currently published research posts. */
export const COMMUNITY_CHART_BUCKET="vc-community-charts";
export type CommunitySnapshotRow={
  idea_id:string;storage_path:string;source_type:"charts_capture"|"local_image";
  captured_at:string;observed_close_at:string|null;chart_symbol:string;
  chart_timeframe:string;width:number;height:number;byte_size:number;
};
export type CommunitySnapshotDisplay={
  signedUrl:string;sourceType:CommunitySnapshotRow["source_type"];
  capturedAt:string;observedCloseAt:string|null;
};
export type CommunityChartDraft={
  dataUrl:string;symbol:string;timeframe:string;capturedAt:string;
  observedCloseAt:string|null;sourceType:"charts_capture"|"local_image";
  width:number;height:number;
};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHART_PATH=(ideaId:string)=>`${ideaId}/chart.webp`;
export async function readCommunitySnapshotDisplays(
  client:CommunityClient,ideaIds:string[],
):Promise<Record<string,CommunitySnapshotDisplay>> {
  const ids=Array.from(new Set(ideaIds.filter(id=>UUID.test(id)))).slice(0,50);
  if(!ids.length)return {};
  const {data,error}=await client.from("vc_community_idea_snapshots")
    .select("idea_id,storage_path,source_type,captured_at,observed_close_at")
    .in("idea_id",ids);
  if(error)throw cleanError(error,"Unable to load chart snapshots");
  const rows=(data||[]) as CommunitySnapshotRow[];
  if(!rows.length)return {};
  const {data:urls,error:urlError}=await client.storage
    .from(COMMUNITY_CHART_BUCKET).createSignedUrls(rows.map(r=>r.storage_path),600);
  if(urlError)throw cleanError(urlError,"Unable to sign chart snapshot URLs");
  const output:Record<string,CommunitySnapshotDisplay>={};
  for(let i=0;i<rows.length;i++){
    const signedUrl=urls?.[i]?.signedUrl;
    if(!signedUrl)continue;
    output[rows[i]!.idea_id]={
      signedUrl,sourceType:rows[i]!.source_type,
      capturedAt:rows[i]!.captured_at,observedCloseAt:rows[i]!.observed_close_at,
    };
  }
  return output;
}

export async function uploadCommunityChartSnapshot(
  client:CommunityClient,ideaId:string,draft:CommunityChartDraft,
):Promise<void>{
  if(!UUID.test(ideaId)||!draft.dataUrl.startsWith("data:image/webp;base64,"))
    throw new Error("CHART_SNAPSHOT_INVALID");
  const response=await fetch(draft.dataUrl);
  const blob=await response.blob();
  if(blob.type!=="image/webp"||blob.size<256||blob.size>2_097_152)
    throw new Error("CHART_SNAPSHOT_FILE_INVALID");
  const path=CHART_PATH(ideaId);
  const {error:uploadError}=await client.storage.from(COMMUNITY_CHART_BUCKET)
    .upload(path,blob,{contentType:"image/webp",cacheControl:"600",upsert:false});
  if(uploadError)throw cleanError(uploadError,"Unable to upload chart image");
  const {error:attachError}=await client.from("vc_community_idea_snapshots").insert({
    idea_id:ideaId,storage_path:path,source_type:draft.sourceType,
    captured_at:draft.capturedAt,observed_close_at:draft.observedCloseAt,
    chart_symbol:draft.symbol,chart_timeframe:draft.timeframe,
    width:draft.width,height:draft.height,byte_size:blob.size,
  });
  if(attachError){
    // Only unlinked files may be deleted (storage RLS enforces this).
    await client.storage.from(COMMUNITY_CHART_BUCKET).remove([path]).catch(()=>{});
    throw cleanError(attachError,"Unable to attach chart to idea");
  }
}
