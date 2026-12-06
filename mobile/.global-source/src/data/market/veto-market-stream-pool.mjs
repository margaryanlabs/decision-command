// One browser-local stream per exact feed. Idle grace avoids StrictMode/remount
// churn, but rapid market navigation must not retain an unbounded socket pool.
export function createMarketStreamPool({schedule,cancel,idleMs=1500,maxIdle=4}){
 const streams=new Map();
 const idle=new Set();
 function cancelIdle(entry){
  if(entry.timer!==null){cancel(entry.timer);entry.timer=null;}
  entry.token=null;idle.delete(entry);
 }
 function retire(key,entry){
  if(streams.get(key)!==entry||entry.listeners.size)return;
  cancelIdle(entry);streams.delete(key);entry.latest=null;entry.retired=true;
  const stop=entry.stop;entry.stop=null;stop?.();
 }
 function subscribe(key,open,listener){
  let entry=streams.get(key);
  if(!entry){
   entry={listeners:new Set(),latest:null,timer:null,token:null,stop:null,retired:false,key};
   streams.set(key,entry);
   const created=entry;
   try{
    created.stop=open(state=>{
     if(created.retired||streams.get(key)!==created)return;
     created.latest=state;
     for(const callback of created.listeners)callback(state);
    });
   }catch(error){retire(key,created);throw error;}
  }
  const current=entry;
  cancelIdle(current);
  // Distinct subscription handles even if the caller passes the same listener.
  const publish=state=>listener(state);
  current.listeners.add(publish);
  if(current.latest!==null)publish(current.latest);
  return ()=>{
   if(!current.listeners.delete(publish)||current.listeners.size)return;
   const token={};current.token=token;idle.add(current);
   current.timer=schedule(()=>{
    if(current.token===token)retire(key,current);
   },idleMs);
   // Evict only idle streams, oldest first. Active owners remain untouched.
   while(idle.size>maxIdle){
    const oldest=idle.values().next().value;
    retire(oldest.key,oldest);
   }
  };
 }
 return Object.freeze({subscribe});
}
