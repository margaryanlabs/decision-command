/**
 * VETO Community Trust & Safety — consumer Charts only.
 * All privileged operations must be enforced by the database's private
 * moderator roster and append-only audit. A client button never grants rights.
 */
import type {CommunityClient} from "@/lib/veto-charts-community-data";

export type CommunityReportStatus="open"|"reviewed"|"dismissed"|"all";
export type CommunityReportType="idea_report"|"comment_report";
export type CommunityReport={
  report_id:string;
  target_type:CommunityReportType;
  target_id:string;
  reporter_id:string;
  reason:string;
  status:"open"|"reviewed"|"dismissed";
  created_at:string;
  reported_text:string|null;
  idea_id:string|null;
};
export type CommunityModeratorAction="hide"|"restore"|"review"|"dismiss";
export type CommunityModeratorTarget="idea"|"comment"|"idea_report"|"comment_report";

export async function reportCommunityComment(
  client:CommunityClient,userId:string,commentId:string,reason:string,
):Promise<void>{
  const normalized=reason.trim();
  if(normalized.length<15||normalized.length>1000)
    throw new Error("Report reason must contain 15 to 1000 characters");
  const {error}=await client.from("vc_community_comment_reports").insert({
    reporter_id:userId,comment_id:commentId,reason:normalized,
  });
  if(error)throw new Error(error.message);
}

export async function listModeratorQueue(
  client:CommunityClient,status:CommunityReportStatus="open",limit=50,
):Promise<CommunityReport[]>{
  const {data,error}=await client.rpc("vc_community_moderation_queue",{
    p_status:status,p_limit:Math.max(1,Math.min(100,limit)),
  });
  if(error)throw new Error(error.code==="42501"?"MODERATION_FORBIDDEN":error.message);
  return (data||[]) as CommunityReport[];
}

export async function moderateCommunityContent(
  client:CommunityClient,action:CommunityModeratorAction,
  targetType:CommunityModeratorTarget,targetId:string,reason:string,
):Promise<void>{
  const normalized=reason.trim();
  if(normalized.length<8||normalized.length>1000)
    throw new Error("Moderation reason must contain 8 to 1000 characters");
  const valid=(action==="hide"||action==="restore")
    ? (targetType==="idea"||targetType==="comment")
    : (targetType==="idea_report"||targetType==="comment_report");
  if(!valid)throw new Error("Invalid moderation action");
  const {data,error}=await client.rpc("vc_community_moderate",{
    p_action:action,p_target_type:targetType,
    p_target_id:targetId,p_reason:normalized,
  });
  if(error)throw new Error(error.code==="42501"?"MODERATION_FORBIDDEN":error.message);
  if(data!==true)throw new Error("Moderation action was not confirmed by server");
}
