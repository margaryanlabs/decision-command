import {useEffect,useRef,useState} from "react";
import {emptyDrawingHistory,researchDrawingStorageKey,validResearchDrawingStore,supportsResearchDrawingHistory,type DrawingHistory} from "@/domain/chart-drawings";

const SYNC_EVENT="veto-research-drawings-changed";

/** Exact existing research storage key. Same-tab writers notify each other;
 * cross-tab changes reload the validated snapshot rather than overwrite it. */
export function useResearchDrawings(symbol:string,interval:string,enabled=true){
 const key=researchDrawingStorageKey(symbol,interval);
 const [history,setHistory]=useState(emptyDrawingHistory);
 const [ready,setReady]=useState(false);
 const [failed,setFailed]=useState(false);
 const ledger=useRef<{key:string;raw:string|null;history:DrawingHistory}|null>(null);
 const admitted=enabled&&supportsResearchDrawingHistory(interval)&&!!symbol;
 useEffect(()=>{
   ledger.current=null;setReady(false);setFailed(false);setHistory(emptyDrawingHistory());
   if(!admitted)return;
   function load(){
     try{
       const raw=localStorage.getItem(key),value:unknown=JSON.parse(raw??"[]");
       if(!validResearchDrawingStore(value,symbol,interval))throw Error("Invalid research drawing store");
       if(ledger.current?.key===key&&ledger.current.raw===raw)return;
       const next={...emptyDrawingHistory(),present:value};
       ledger.current={key,raw,history:next};setHistory(next);setFailed(false);setReady(true);
     }catch{ledger.current=null;setHistory(emptyDrawingHistory());setFailed(true);setReady(false);}
   }
   load();
   const sync=(event:StorageEvent)=>{if(event.key===key||event.key===null)load();};
   const localSync=(event:Event)=>{if((event as CustomEvent<string>).detail===key)load();};
   window.addEventListener("storage",sync);window.addEventListener(SYNC_EVENT,localSync);
   return()=>{ledger.current=null;window.removeEventListener("storage",sync);window.removeEventListener(SYNC_EVENT,localSync);};
 },[key,symbol,interval,admitted]);
 const mutate=(update:(old:DrawingHistory)=>DrawingHistory)=>{
   const previous=ledger.current;
   if(!admitted||!previous||previous.key!==key)return;
   try{
     if(localStorage.getItem(key)!==previous.raw)throw Error("Research drawing store changed");
     const next=update(previous.history);
     if(next===previous.history)return;
     if(!validResearchDrawingStore(next.present,symbol,interval))throw Error("Invalid research drawing update");
     const raw=JSON.stringify(next.present);
     localStorage.setItem(key,raw);
     if(localStorage.getItem(key)!==raw)throw Error("Research drawing save unverified");
     ledger.current={key,raw,history:next};setHistory(next);
     window.dispatchEvent(new CustomEvent(SYNC_EVENT,{detail:key}));
   }catch{ledger.current=null;setFailed(true);setReady(false);}
 };
 const current=admitted&&ledger.current?.key===key;
 return {history:current?history:emptyDrawingHistory(),ready:!!current&&ready,failed,mutate};
}
