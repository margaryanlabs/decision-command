/* MARKET REMEMBERS V35 / ONE CAMERA JOURNEY DIRECTOR
 * Coordinates the six existing worlds without replacing the original PEOPLE,
 * EVENT CORE or four shared-WebGL satellite renderers.
 * Owns the route/phase/focus for every flight; each genuine world retains the
 * renderer's rotation, drag, historical records and shader resources.
 */
(()=>{
'use strict';
const app=document.getElementById('app');
if(!app||document.getElementById('v35CameraLens'))return;
const worlds=new Set(['people','events','decisions','agora','mirror','guilds']);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const lens=document.createElement('div');
lens.id='v35CameraLens';lens.className='v35-camera-lens';
lens.setAttribute('aria-hidden','true');
lens.innerHTML='<i class="v35-lens-ring"></i><i class="v35-lens-glow"></i>';
app.append(lens);
let epoch=0,journey=null;
function destinationNode(id){
 if(id==='events')return document.getElementById('v24EventOrbit')||
  document.querySelector('[data-v23-world="events"]');
 if(id==='people')return document.querySelector('[data-v23-world="people"]')||
  document.getElementById('gl');
 return document.querySelector('[data-v23-world="'+id+'"]');
}
function cameraPoint(id){
 const w=Math.max(1,window.innerWidth||1),h=Math.max(1,window.innerHeight||1);
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 // PEOPLE has a real, responsive WebGL center. A solar label sits below the
 // sphere and is NOT a valid camera target; ask the original renderer first.
 const globe=id==='people'?window.MarketPeopleCamera?.screenCenter:null;
 if(globe&&Number.isFinite(globe.x)&&Number.isFinite(globe.y)){
  return {x:clamp(globe.x/w*100,5,95),
   y:clamp(globe.y/h*100,7,93),anchored:true};
 }
 const node=destinationNode(id);
 // EVENT CORE's real sphere is inside a clickable host that also contains
 // a caption. Focusing on the host centre instead of its WebGL sphere causes
 // the camera ring to drift visibly below the planet.
 const globeNode=id==='events'?
  node?.querySelector?.('.v24-planet-frame')||node:node;
 const rect=globeNode?.getBoundingClientRect?.();
 if(!rect||!Number.isFinite(rect.left+rect.top+rect.width+rect.height)||
    rect.width<=0||rect.height<=0){
  return {x:50,y:50,anchored:false};
 }
 // Match the real V26 WebGL satellite's y centre (its label is lower than
 // the painted sphere); the EVENT orb already uses its true frame.
 const yFraction=['decisions','agora','mirror','guilds'].includes(id)?
  (w<820?.34:.36):.5;
 return {x:clamp((rect.left+rect.width*.5)/w*100,5,95),
  y:clamp((rect.top+rect.height*yFraction)/h*100,7,93),anchored:true};
}
function refresh(){
 if(!journey)return false;
 const point=cameraPoint(journey.id);
 journey.point=point;
 app.style.setProperty('--v35-camera-x',point.x.toFixed(2)+'%');
 app.style.setProperty('--v35-camera-y',point.y.toFixed(2)+'%');
 return true;
}
window.addEventListener?.('resize',refresh,{passive:true});
window.addEventListener?.('orientationchange',refresh,{passive:true});
function clear(){
 delete app.dataset.v35CameraState;
 delete app.dataset.v35CameraWorld;
 delete app.dataset.v35CameraOrigin;
 lens.classList.remove('is-approaching','is-committed');
}
function abort(ticket){
 if(!journey||(ticket!==undefined&&ticket!==journey.ticket))return false;
 epoch++;journey=null;clear();return true;
}
function begin(id,origin='map'){
 if(!worlds.has(id))return null;
 abort();
 const ticket=++epoch,point=cameraPoint(id);
 journey={ticket,id,origin:String(origin),phase:'approach',point};
 app.style.setProperty('--v35-camera-x',point.x.toFixed(2)+'%');
 app.style.setProperty('--v35-camera-y',point.y.toFixed(2)+'%');
 app.dataset.v35CameraState='approach';
 app.dataset.v35CameraWorld=id;
 app.dataset.v35CameraOrigin=String(origin);
 lens.classList.remove('is-committed');
 lens.classList.add('is-approaching');
 return ticket;
}
function commit(ticket){
 if(!journey||journey.ticket!==ticket||journey.phase!=='approach')return false;
 journey.phase='committed';app.dataset.v35CameraState='committed';
 lens.classList.remove('is-approaching');lens.classList.add('is-committed');
 // These calls operate the REAL native renderer/camera, not a duplicate globe.
 if(journey.id==='people')window.MarketPeopleCamera?.settleEntrance?.();
 if(journey.id==='events')window.MarketEventPlanet?.settleEntrance?.();
 return true;
}
function finish(ticket){
 if(!journey||journey.ticket!==ticket)return false;
 epoch++;journey=null;clear();return true;
}
window.MarketCameraDirector=Object.freeze({
 begin,commit,finish,abort,cameraPoint,refresh,
 get active(){return !!journey;},
 get phase(){return journey?.phase||'idle';},
 get destination(){return journey?.id||'';},
 get ticket(){return journey?.ticket||null;},
 get reducedMotion(){return reduced;},
 version:'37.0.0'
});
})();