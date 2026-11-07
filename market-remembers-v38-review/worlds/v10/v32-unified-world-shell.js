/* Market Remembers V32 — one navigable product, six destinations.
 * This is a shared in-document navigation shell, NOT a replacement renderer:
 * PEOPLE + EVENT CORE keep their original graphics and research content.
 * The four labs remain explicitly local research rooms (no fake accounts).
 */
(()=>{
'use strict';
const app=document.getElementById('app'),scene=document.getElementById('scene');
if(!app||!scene||document.getElementById('v32WorldShell'))return;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const ids=['people','events','decisions','agora','mirror','guilds'];
const names=['PEOPLE','EVENT CORE','DECISIONS','AGORA','MIRROR','GUILDS'];
const native=new Set(['people','events']);
const engine=()=>window.MarketHistoryModes;
const map=()=>window.MarketNativeUniverse;
const rooms=()=>window.MarketWorldChambers;
const shell=document.createElement('section');
shell.id='v32WorldShell';shell.className='v32-world-shell';
shell.setAttribute('aria-label','Общая навигация Market Remembers');
shell.innerHTML=[
 '<header class="v32-world-bar"><div class="v32-world-brand">',
 '<img src="v10/v27-veto-mark.svg" alt="" width="32" height="32">',
 '<span><strong>VETO</strong><small>MARKET REMEMBERS</small></span></div>',
 '<div class="v32-world-tools">',
 '<button type="button" data-v32-action="archive" class="v32-people-action">АРХИВ</button>',
 '<button type="button" data-v32-action="trace" class="v32-people-action">МОЙ СЛЕД</button>',
 '<details class="v32-people-menu"><summary aria-label="Открыть действия PEOPLE">ДЕЙСТВИЯ</summary>',
 '<div class="v32-people-pop"><button type="button" data-v32-action="archive">АРХИВ</button>',
 '<button type="button" data-v32-action="trace">МОЙ СЛЕД</button></div></details>',
 '<button type="button" data-v32-action="map" class="v32-map-button">✧ <span>ВСЕЛЕННАЯ</span></button>',
 '</div></header>',
 '<nav class="v32-world-nav" aria-label="Шесть миров одной финансовой вселенной">',
 ids.map((id,i)=>'<button type="button" data-v32-world="'+id+'" aria-label="Мир '+names[i]+
 '">'+names[i]+'</button>').join(''),
 '</nav>',
 '<div class="v32-native-veil" aria-hidden="true"></div>',
 '<span class="v32-world-status" aria-live="polite" role="status"></span>'
].join('');
app.append(shell);
app.classList.add('v32-shell-loaded');
let switching=false,step=0,transitionTimer=0,watchdog=0,cameraTicket=null;
const status=shell.querySelector('.v32-world-status');
function currentNative(){return engine()?.mode==='events'||engine()?.mode==='connections'?'events':'people';}
function show(){
 const inMap=!!map()?.active;
 const inRoom=!!rooms()?.active;
 const drawer=document.getElementById('drawer');
 const shouldShow=!inMap&&!inRoom&&(drawer?.hidden!==false);
 shell.hidden=!shouldShow;
 if(app.classList.contains('v32-shell-active')!==shouldShow)
  app.classList.toggle('v32-shell-active',shouldShow);
 const id=inRoom?rooms().world:currentNative();
 shell.dataset.world=id;
 for(const button of shell.querySelectorAll('[data-v32-world]')){
  const selected=button.dataset.v32World===id;
  button.setAttribute('aria-current',selected?'page':'false');
 }
}
function resetSwitch(){
 if(cameraTicket){
  window.MarketCameraDirector?.abort(cameraTicket);
  cameraTicket=null;
 }
 switching=false;
 step++;
 if(transitionTimer)clearTimeout(transitionTimer);
 if(watchdog)clearTimeout(watchdog);
 transitionTimer=0;watchdog=0;
 app.classList.remove('v32-native-switch');
 shell.removeAttribute('aria-busy');
 show();
}
function selectNative(id){
 const api=engine();
 if(!api||typeof api.setMode!=='function'){
  status.textContent='Историческая сцена ещё загружается.';
  return false;
 }
 if(switching)return false;
 if(id===currentNative())return true;
 switching=true;
 cameraTicket=window.MarketCameraDirector?.begin(id,'native')||null;
 const token=++step;
 app.classList.add('v32-native-switch');
 shell.setAttribute('aria-busy','true');
 status.textContent='Переходим в '+(id==='people'?'PEOPLE':'EVENT CORE');
 // The V16 portal explicitly skips itself while this shared shell owns
 // the handoff, so an old full-screen "different universe" never appears.
 transitionTimer=setTimeout(()=>{
  if(token!==step)return;
  transitionTimer=0;
  try{
   api.setMode(id,true,()=>{
    if(token!==step)return;
    // The real renderer has committed: disarm the watchdog before the
    // 240ms finishing motion, including when a background tab was paused.
    if(watchdog){clearTimeout(watchdog);watchdog=0;}
    // The native GPU engine has committed its mode; only now settle the
    // genuine camera rather than animating a substitute sphere.
    if(cameraTicket)window.MarketCameraDirector?.commit(cameraTicket);
    show();
    transitionTimer=setTimeout(()=>{
     if(token===step){
      if(cameraTicket){
       window.MarketCameraDirector?.finish(cameraTicket);cameraTicket=null;
      }
      resetSwitch();status.textContent='Открыт '+names[ids.indexOf(id)];
     }
    },reduce?0:240);
   });
  }catch(error){
   if(token!==step)return;
   status.textContent='Не удалось переключить мир.';
   console.warn('V32 native mode switch failed',error);
   resetSwitch();
  }
 },reduce?0:140);
 watchdog=setTimeout(()=>{
  if(token!==step)return;
  status.textContent='Переход не подтвердился. Попробуй ещё раз.';
  resetSwitch();
 },3200);
 return true;
}
function selectLab(id){
 if(switching)return;
 const universe=map(),chambers=rooms();
 if(!universe||!chambers)return;
 const returnTo=currentNative();
 universe.open();
 chambers.open(id,{returnTo});
 show();
}
function selectWorld(id){
 if(!ids.includes(id)||switching)return;
 if(native.has(id)){selectNative(id);return;}
 selectLab(id);
}
shell.addEventListener('click',event=>{
 const target=event.target.closest('button');
 if(!target)return;
 const destination=target.dataset.v32World;
 if(destination){selectWorld(destination);return;}
 const action=target.dataset.v32Action;
 if(action==='map'){resetSwitch();map()?.open();show();return;}
 // Reuse the real PEOPLE archive/legacy handlers, not a duplicate page.
 if(action==='archive'||action==='trace'){
  shell.querySelector('.v32-people-menu')?.removeAttribute('open');
  document.querySelector('.header-nav [data-open="'+(action==='archive'?'archive':'legacy')+'"]')?.click();
 }
});
window.addEventListener('popstate',()=>{
 // The room may start a native switch during this popstate dispatch. It is
 // not a stale transition; consume the one-dispatch exemption and continue.
 if(app.classList.contains('v34-popstate-native')){
  app.classList.remove('v34-popstate-native');
  show();
  return;
 }
 if(switching)resetSwitch();else show();
});
if(typeof MutationObserver==='function'){
 const observer=new MutationObserver(show);
 observer.observe(app,{attributes:true,attributeFilter:['class','data-mh-mode']});
 const drawer=document.getElementById('drawer');
 if(drawer)observer.observe(drawer,{attributes:true,attributeFilter:['hidden']});
 // Store the observer for a future shell re-mount; no document-wide subtree scan.
 shell._v32Observer=observer;
}
show();
window.MarketUnifiedWorlds=Object.freeze({
 select:selectWorld,native:selectNative,sync:show,
 get world(){return rooms()?.active?rooms().world:currentNative();},
 get visible(){return !shell.hidden;},
 version:'38.0.0'
});
})();
