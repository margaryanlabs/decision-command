// Single-flight foreground reachability checks; no credentials or financial requests.
export function createForegroundProbe({read,probe,publish,schedule,cancel,clock=Date.now,interval=15000}){
 let timer=null,flight=null,last=null,stopped=false,visibleBefore=false;
 function clearTimer(){if(timer!==null){cancel(timer);timer=null}}
 function abort(){const old=flight;flight=null;old?.abort()}
 function arm(delay){clearTimer();timer=schedule(()=>{timer=null;sync()},delay)}
 function sync(){
  if(stopped)return;
  const {visible,online,web}=read();
  if(!visible){visibleBefore=false;last=null;clearTimer();abort();return}
  if(!visibleBefore){last=null;visibleBefore=true}
  if(!online||!web){clearTimer();abort();last=null;publish(online?'device-online':'offline');return}
  if(flight)return;
  const remaining=last===null?0:Math.max(0,interval-(clock()-last));
  if(remaining>0){if(timer===null)arm(remaining);return}
  clearTimer();last=clock();const controller=new AbortController();flight=controller;
  void (async()=>{
   try{const result=await probe(controller.signal);if(!stopped&&flight===controller&&read().visible&&read().online&&!controller.signal.aborted)publish(result==='reachable'?'reachable':'unreachable')}
   catch{if(!stopped&&flight===controller&&read().visible&&read().online&&!controller.signal.aborted)publish('unreachable')}
   finally{if(flight===controller){flight=null;sync()}}
  })();
 }
 function stop(){stopped=true;clearTimer();abort()}
 return {sync,stop};
}
