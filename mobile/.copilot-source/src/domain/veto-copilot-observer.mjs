// COP-008A: bounded foreground session, not server Sentinel or worker.
export function createCopilotObserver(){
 let state="IDLE",anchor=null,expires=0,events=[],count=0;
 const valid=o=>o&&typeof o.scope==="string"&&o.scope.length>0&&o.scope.length<=512&&Number.isSafeInteger(o.close)&&o.close>=1e12&&Number.isSafeInteger(o.step)&&o.step>0&&typeof o.fingerprint==="string"&&o.fingerprint.length>0&&o.fingerprint.length<=256;
 const snapshot=()=>Object.freeze({state,anchor:anchor?Object.freeze({...anchor}):null,expires,events:Object.freeze([...events]),count});
 function stop(reason){state=reason;return snapshot();}
 function tick(now){if(state==="WATCHING"){if(!Number.isSafeInteger(now)||now>=expires)stop("EXPIRED");else if(now-anchor.close>anchor.step+180000)stop("DATA_UNAVAILABLE");}return snapshot();}
 return Object.freeze({
  start(o,now,duration){
   if(state==="WATCHING"||!valid(o)||o.replay!==false||!Number.isSafeInteger(now)||o.close>=now||now-o.close>o.step+180000||!Number.isSafeInteger(duration)||duration<60000||duration>3600000)return false;
   anchor={scope:o.scope,close:o.close,step:o.step,fingerprint:o.fingerprint};expires=now+duration;events=[];count=0;state="WATCHING";return true;
  },
  tick,
  stop(){return state==="WATCHING"?stop("STOPPED"):snapshot();},
  observe(o,now,calculate,classify){
   tick(now);if(state!=="WATCHING")return snapshot();
   if(!valid(o)||o.replay!==false)return stop("DATA_UNAVAILABLE");
   if(o.scope!==anchor.scope||o.step!==anchor.step)return stop("SCOPE_CHANGED");
   if(o.close===anchor.close)return o.fingerprint===anchor.fingerprint?snapshot():stop("DATA_CORRECTED");
   if(o.close!==anchor.close+anchor.step||o.previousFingerprint!==anchor.fingerprint)return stop("DATA_GAP");
   if(o.close>=now||now-o.close>o.step+180000)return stop("DATA_UNAVAILABLE");
   let delta;try{delta=calculate();}catch{return stop("DATA_UNAVAILABLE");}
   if(!delta||delta.status!=="READY"||delta.earlierTime!==anchor.close||delta.currentTime!==o.close||!["UP","DOWN","RANGE"].includes(delta.change?.directionBefore)||!["UP","DOWN","RANGE"].includes(delta.change?.directionAfter))return stop("DATA_UNAVAILABLE");
   const directionBefore=delta.change.directionBefore,directionAfter=delta.change.directionAfter;
   const batch=[];
   if(directionBefore!==directionAfter)batch.push(Object.freeze({id:JSON.stringify([o.scope,o.close,"STRUCTURE_DIRECTION_CHANGED"]),kind:"STRUCTURE_DIRECTION_CHANGED",scope:o.scope,before:directionBefore,after:directionAfter,from:anchor.close,to:o.close}));
   if(typeof classify==="function"){
    let extra;try{extra=classify(delta);}catch{return stop("DATA_UNAVAILABLE");}
    if(!Array.isArray(extra)||extra.length>8)return stop("DATA_UNAVAILABLE");
    const ids=new Set(batch.map(e=>e.id));
    for(const event of extra){
     if(!event||event.scope!==o.scope||event.from!==anchor.close||event.to!==o.close||typeof event.id!=="string"||!["BOS_CONFIRMED","SHIFT_CANDIDATE","DIRECTION_DISAGREEMENT","ATR_CHANGE","LEVEL_ADDED","LEVEL_NO_LONGER_DETECTED","LEVEL_UPDATED"].includes(event.kind))return stop("DATA_UNAVAILABLE");
     if(!ids.has(event.id)){ids.add(event.id);batch.push(Object.freeze({...event}));}
    }
   }
   events=[...events,...batch].slice(-20);count+=batch.length;
   anchor={scope:o.scope,close:o.close,step:o.step,fingerprint:o.fingerprint};return snapshot();
  },
  snapshot
 });
}
