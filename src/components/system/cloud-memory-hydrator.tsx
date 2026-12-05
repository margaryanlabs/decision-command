import {useEffect} from "react";
import {supabase} from "@/lib/supabase";
import {bindDecisionMemoryOwner,notifyDecisionMemoryStorage} from "@/domain/decision-memory";

/** Bind the legacy institutional journal to the verified institutional
 * account only. No cloud hydration, no migration, no consumer identity join. */
export function CloudMemoryHydrator() {
 useEffect(()=>{
  bindDecisionMemoryOwner(null);
  if(!supabase)return;
  const client=supabase;
  let alive=true,revision=0;
  let timer:ReturnType<typeof setTimeout>|null=null;
  const sub=client.auth.onAuthStateChange((_event,session)=>{
   const request=++revision;
   if(timer!==null){clearTimeout(timer);timer=null;}
   bindDecisionMemoryOwner(null);
   if(!session?.user.id||!session.access_token)return;
   const owner=session.user.id,token=session.access_token;
   // Verify outside the synchronous auth callback to avoid auth lock reentry.
   timer=setTimeout(()=>{
    timer=null;
    void (async()=>{
     try{
      const verified=await client.auth.getUser(token);
      const latest=await client.auth.getSession();
      if(!alive||request!==revision||verified.error||verified.data.user?.id!==owner||
        latest.error||latest.data.session?.user.id!==owner||latest.data.session.access_token!==token)return;
      bindDecisionMemoryOwner(owner);
     }catch{/* stay closed */}
    })();
   },0);
  });
  const storage=(event:StorageEvent)=>notifyDecisionMemoryStorage(event.key);
  window.addEventListener("storage",storage);
  return()=>{
   alive=false;revision++;if(timer!==null)clearTimeout(timer);
   sub.data.subscription.unsubscribe();window.removeEventListener("storage",storage);
   bindDecisionMemoryOwner(null);
  };
 },[]);
 return null;
}
