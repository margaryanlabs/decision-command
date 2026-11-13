import {useCallback,useEffect,useMemo,useState} from "react";
import type {User} from "@supabase/supabase-js";
import {
  chartsCommunityClient,ensureChartsCommunityProfile,readCommunityFeed,
  readCommunityComments,readCommunityUserState,readCommunitySnapshotDisplays,
  type CommunitySnapshotDisplay,
  type CommunityIdeaRow,type CommunityCommentRow,type CommunityProfileRow,
} from "@/lib/veto-charts-community-data";

/** One consumer-only data boundary for Community. No cross-product credentials. */
export function useChartsCommunity(locale:"ru"|"en"){
  const client=useMemo(()=>chartsCommunityClient(),[]);
  const [user,setUser]=useState<User|null>(null);
  const [ready,setReady]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState<string|null>(null);
  const [ideas,setIdeas]=useState<CommunityIdeaRow[]>([]);
  const [profiles,setProfiles]=useState<Record<string,CommunityProfileRow>>({});
  const [snapshots,setSnapshots]=useState<Record<string,CommunitySnapshotDisplay>>({});
  const [bookmarks,setBookmarks]=useState<string[]>([]);
  const [reactions,setReactions]=useState<string[]>([]);
  const [follows,setFollows]=useState<string[]>([]);
  const [commentMap,setCommentMap]=useState<Record<string,CommunityCommentRow[]>>({});
  const [commentAuthorMap,setCommentAuthorMap]=useState<Record<string,CommunityProfileRow>>({});

  useEffect(()=>{
    if(!client){setReady(true);return;}
    let active=true;
    void client.auth.getUser().then(({data,error})=>{
      if(active){setUser(!error?(data.user??null):null);setReady(true);}
    }).catch(()=>{if(active){setReady(true);setUser(null);}});
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
      if(active){setUser(session?.user??null);setReady(true);}
    });
    return()=>{active=false;subscription.unsubscribe();};
  },[client]);

  const refreshFeed=useCallback(async()=>{
    if(!client){setLoading(false);return;}
    setLoading(true);
    try{
      const result=await readCommunityFeed(client);
      setIdeas(result.ideas);setProfiles(result.profiles);setError(null);
      try{
        const next=await readCommunitySnapshotDisplays(client,result.ideas.map(idea=>idea.id));
        setSnapshots(next);
      }catch{setSnapshots({});} // Feed remains available if Storage URLs fail.
    }catch(error){
      setError(error instanceof Error?error.message:String(error));
    }finally{setLoading(false);}
  },[client]);

  useEffect(()=>{void refreshFeed();},[refreshFeed]);

  useEffect(()=>{
    if(!client||!ready)return;
    if(!user){setBookmarks([]);setReactions([]);setFollows([]);return;}
    let active=true;
    void (async()=>{
      try{
        await ensureChartsCommunityProfile(client,user,locale);
        const snapshot=await readCommunityUserState(client,user.id);
        if(active){
          setBookmarks(snapshot.bookmarks);
          setReactions(snapshot.reactions);
          setFollows(snapshot.follows);
        }
      }catch(error){
        if(active)setError(error instanceof Error?error.message:String(error));
      }
    })();
    return()=>{active=false;};
  },[client,user?.id,ready,locale]);

  const refreshSnapshot=useCallback(async(ideaId:string)=>{
    if(!client)return;
    const found=await readCommunitySnapshotDisplays(client,[ideaId]);
    setSnapshots(previous=>({...previous,...found}));
  },[client]);

  const refreshComments=useCallback(async(ideaId:string)=>{
    if(!client)return;
    const result=await readCommunityComments(client,ideaId);
    setCommentMap(previous=>({...previous,[ideaId]:result.comments}));
    setCommentAuthorMap(previous=>({...previous,...result.profiles}));
  },[client]);

  return {
    client,user,ready,loading,error,ideas,profiles,snapshots,refreshSnapshot,
    bookmarks,setBookmarks,reactions,setReactions,follows,setFollows,
    commentMap,commentAuthorMap,refreshFeed,refreshComments,setCommentMap,setError,
  };
}
