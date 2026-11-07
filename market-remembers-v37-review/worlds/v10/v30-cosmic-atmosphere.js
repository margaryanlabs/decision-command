/* MARKET REMEMBERS V30 — living cosmic atmosphere.
 * Genuine Canvas 2D starfield + coherent cross-world energy paths + comet motion.
 * Decorative: no hit targets, no market claims, no WebGL context, no network.
 * Adaptive frame budget for Fold devices and true reduced-motion fallback.
 */
(()=>{
 'use strict';
 const hub=document.getElementById('v23Cosmos');
 if(!hub || document.getElementById('v30CosmicFX')) return;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const mobile=()=>window.innerWidth<=820;
 const canvas=document.createElement('canvas');
 canvas.id='v30CosmicFX';canvas.className='v30-cosmic-fx';
 canvas.setAttribute('aria-hidden','true');
 hub.insertBefore(canvas,hub.querySelector('.v23-orbit'));
 const ctx=canvas.getContext('2d',{alpha:true});
 if(!ctx) return;
 const back=document.createElement('canvas');
 const backCtx=back.getContext('2d',{alpha:true});
 let w=0,h=0,dpr=1,frame=0,active=false,disposed=false,last=0,lastTime=0,travelUntil=0,focusId='';
 let points=[],stars=[],comets=[],cycles=0,renderCount=0;
 const palette={
  decisions:['#f8a060','#fb6344'],
  agora:['#de96ff','#9d53e6'],
  mirror:['#e2faff','#7fc4ed'],
  guilds:['#8ff7c4','#39bc9e'],
  events:['#b99cff','#7c65f2'],
  people:['#95e5ff','#4a95d9']
 };
 const ids=['people','decisions','events','agora','mirror','guilds'];
 const pos=new Map();
 // Seeded, deterministic spatial distribution: resizing does not reshuffle the sky.
 let seed=0x29c05;
 const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
 const min=(a,b)=>Math.min(a,b),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 function boxPoint(id){
  const node=id==='events'?document.getElementById('v24EventOrbit'):
   hub.querySelector('[data-v23-world="'+id+'"]');
  if(!node)return null;
  const b=node.getBoundingClientRect(),r=hub.getBoundingClientRect();
  if(b.width<1||b.height<1)return null;
  // The EVENT host includes a caption; center its physical sphere, not the label.
  if(id==='events'){
   const globe=node.querySelector('.v24-planet-frame');
   if(globe){const s=globe.getBoundingClientRect();return {x:s.left+s.width*.5-r.left,y:s.top+s.height*.5-r.top,id};}
  }
  // Satellite hit boxes are taller than the actual circular renders.
  return {x:b.left+b.width*.5-r.left,y:b.top+b.height*(id==='people'?.43:.34)-r.top,id};
 }
 function refreshPositions(){
  pos.clear();
  for(const id of ids){const p=boxPoint(id);if(p)pos.set(id,p);}
  // The original PEOPLE WebGL sphere remains visible behind the map.
  // Its central node should track the label but connect from upper sphere interior.
  const p=pos.get('people');
  if(p)pos.set('people',{...p,y:clamp(p.y-h*.26,h*.35,h*.62)});
 }
 function nebula(g,x,y,rx,ry,color,opacity){
  g.save();g.translate(x,y);g.scale(rx,ry);
  const shade=g.createRadialGradient(0,0,.03,0,0,1);
  shade.addColorStop(0,color);shade.addColorStop(.46,color+'88');shade.addColorStop(1,color+'00');
  g.globalAlpha=opacity;g.fillStyle=shade;g.beginPath();g.arc(0,0,1,0,Math.PI*2);g.fill();g.restore();
 }
 function drawBackdrop(){
  if(!backCtx)return;
  back.width=canvas.width;back.height=canvas.height;
  backCtx.setTransform(dpr,0,0,dpr,0,0);
  backCtx.clearRect(0,0,w,h);
  // Restrict colored clouds to the rim: PEOPLE keeps a readable blue/black globe.
  nebula(backCtx,w*.92,h*.22,w*.43,h*.31,'#6342ba',.29);
  nebula(backCtx,-w*.12,h*.63,w*.39,h*.34,'#154b82',.22);
  nebula(backCtx,w*.59,h*.98,w*.69,h*.23,'#673e8a',.18);
  nebula(backCtx,w*.81,h*.83,w*.23,h*.20,'#186b67',.16);
  for(const s of stars){
   backCtx.globalAlpha=s.a;
   backCtx.fillStyle=s.warm?'#ffc8a6':'#d9eaff';
   backCtx.beginPath();backCtx.arc(s.x*w,s.y*h,s.r,0,Math.PI*2);backCtx.fill();
  }
  backCtx.globalAlpha=1;
 }
 function spawnComet(index){
  const wide=mobile(),lane=(index%5),f=random();
  // Staggered diagonals preserve a quiet central planet and title hierarchy.
  const preset=[
   {x:.28,y:.12,vx:.23,vy:-.08},
   {x:.86,y:.26,vx:-.20,vy:.10},
   {x:.44,y:.82,vx:.18,vy:-.10},
   {x:.11,y:.57,vx:.17,vy:-.11},
   {x:.73,y:.74,vx:-.16,vy:-.09}
  ][lane];
  const scale=min(w,h);
  return {
   x:(preset.x+(.5-f)*.14)*w,y:(preset.y+(random()-.5)*.14)*h,
   vx:preset.vx*scale,vy:preset.vy*scale,
   // At least two comets are already in flight when the mobile map opens.
   age:index===0?.42:index===1?.78:-random()*3-1,life:wide?1.65:2.2,
   tail:wide?65+random()*40:95+random()*75,
   color:index%3===0?'124,203,255':index%3===1?'255,179,112':'183,141,255'
  };
 }
 function resize(){
  if(disposed)return;
  const r=hub.getBoundingClientRect();
  w=Math.max(1,r.width);h=Math.max(1,r.height);
  dpr=min(window.devicePixelRatio||1,mobile()?1.18:1.5);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  canvas.style.width=w+'px';canvas.style.height=h+'px';
  ctx.setTransform(dpr,0,0,dpr,0,0);
  seed=0x29c05;stars=[];
  const count=mobile()?86:180;
  for(let i=0;i<count;i++)stars.push({x:random(),y:random(),
   r:.35+random()*.94,a:.14+random()*.55,
   warm:random()>.87,phase:random()*6.283});
  comets=Array.from({length:mobile()?3:5},(_,i)=>spawnComet(i));
  refreshPositions();drawBackdrop();render(0,0,true);
 }
 function curve(a,b,shift=0){
  const dx=b.x-a.x,dy=b.y-a.y;
  const bend=(shift||1)*(mobile()?14:35);
  return {
   a,b,
   c:{x:(a.x+b.x)*.5-dy*.09+bend,y:(a.y+b.y)*.5+dx*.07-bend*.4}
  };
 }
 function sample(q,t){
  const u=1-t;return {
   x:u*u*q.a.x+2*u*t*q.c.x+t*t*q.b.x,
   y:u*u*q.a.y+2*u*t*q.c.y+t*t*q.b.y
  };
 }
 function connections(seconds){
  const people=pos.get('people');if(!people)return;
  const links=mobile()?
   [['people','decisions'],['people','events'],['people','guilds'],['people','mirror']]:
   [['people','decisions'],['people','events'],['people','agora'],['people','guilds'],['people','mirror'],['decisions','agora']];
  ctx.save();ctx.globalCompositeOperation='screen';
  links.forEach(([from,to],index)=>{
   const a=pos.get(from),b=pos.get(to);
   if(!a||!b)return;
   const q=curve(a,b,index%2===0?1:-1);
   const c=palette[to][0],focusing=focusId===to&&seconds<travelUntil;
   ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(q.c.x,q.c.y,b.x,b.y);
   ctx.strokeStyle=focusing?'rgba(230,248,255,.58)':'rgba(130,188,225,.12)';
   ctx.lineWidth=focusing?1.8:.75;ctx.stroke();
   const progress=reduce?.47:((seconds*.076+index*.23)%1);
   const dot=sample(q,progress);
   ctx.fillStyle=c;ctx.shadowColor=c;ctx.shadowBlur=focusing?18:9;
   ctx.globalAlpha=focusing?.95:.54;
   ctx.beginPath();ctx.arc(dot.x,dot.y,focusing?2.9:1.5,0,Math.PI*2);ctx.fill();
   ctx.globalAlpha=1;
  });
  ctx.restore();
  for(const p of pos.values()){
   if(p.id==='people')continue;
   const special=focusId===p.id&&seconds<travelUntil;
   const radius=special?18:mobile()?9:14;
   ctx.save();ctx.globalAlpha=special?.42:.15;
   ctx.strokeStyle=palette[p.id][0];ctx.lineWidth=special?1.6:.8;
   ctx.beginPath();ctx.arc(p.x,p.y,radius+(reduce?0:Math.sin(seconds*1.4+p.x)*1.3),0,Math.PI*2);ctx.stroke();
   ctx.restore();
  }
 }
 function cometDraw(c,seconds,delta,still){
  if(c.age<0){if(!still)c.age+=delta;return;}
  if(!still)c.age+=delta;
  if(c.age>=c.life){
   const restart=spawnComet(++cycles);Object.assign(c,restart);c.age=-.4-random()*3.3;return;
  }
  const t=clamp(c.age/c.life,0,1);
  const fade=Math.sin(Math.PI*t)*.8;
  const px=c.x+c.vx*c.age,py=c.y+c.vy*c.age;
  const angle=Math.atan2(c.vy,c.vx);
  const length=c.tail*clamp(.35+t*2,0,1);
  const tx=px-Math.cos(angle)*length,ty=py-Math.sin(angle)*length;
  ctx.save();ctx.globalCompositeOperation='screen';
  const grad=ctx.createLinearGradient(tx,ty,px,py);
  grad.addColorStop(0,'rgba('+c.color+',0)');
  grad.addColorStop(.64,'rgba('+c.color+','+(fade*.24)+')');
  grad.addColorStop(1,'rgba(255,250,239,'+(fade*.93)+')');
  ctx.strokeStyle=grad;ctx.lineWidth=mobile()?1.35:1.7;ctx.lineCap='round';
  ctx.shadowColor='rgba('+c.color+',.7)';ctx.shadowBlur=13;
  ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(px,py);ctx.stroke();
  ctx.fillStyle='rgba(247,252,255,'+fade+')';
  ctx.beginPath();ctx.arc(px,py,mobile()?1.65:2.35,0,Math.PI*2);ctx.fill();
  ctx.restore();
 }
 function render(seconds,delta,still=false){
  if(w<2||h<2)return;
  ctx.clearRect(0,0,w,h);
  if(back.width)ctx.drawImage(back,0,0,w,h);
  if(!reduce){
   // Slow, cheap glints on top of the static sky layer.
   for(let i=0;i<stars.length;i+=11){
    const s=stars[i],v=.11+.11*(.5+.5*Math.sin(seconds*.9+s.phase));
    ctx.globalAlpha=v;ctx.fillStyle='#e9f8ff';ctx.beginPath();
    ctx.arc(s.x*w,s.y*h,s.r*2.1,0,Math.PI*2);ctx.fill();
   }
   ctx.globalAlpha=1;
  }
  connections(seconds);
  for(const c of comets)cometDraw(c,seconds,delta,still);
  renderCount++;
 }
 function tick(t){
  frame=0;
  if(disposed||!active||hub.hidden||document.hidden)return;
  const minStep=mobile()?45:33;
  if(t-last<minStep){schedule();return;}
  const delta=clamp(lastTime?(t-lastTime)/1000:0,0,.09);
  last=t;lastTime=t;
  render(t/1000,delta);
  schedule();
 }
 function schedule(){
  if(frame||disposed||!active||reduce||hub.hidden||document.hidden)return;
  frame=requestAnimationFrame(tick);
 }
 function activate(){
  active=true;last=0;lastTime=0;
  const box=hub.getBoundingClientRect();
  if(Math.abs(box.width-w)>2||Math.abs(box.height-h)>2)resize();
  refreshPositions();render(0,0,true);schedule();
 }
 function pause(){
  active=false;if(frame)cancelAnimationFrame(frame);frame=0;
 }
 function travel(id){
  if(!ids.includes(id))return;
  focusId=id;travelUntil=(performance.now()/1000)+1.4;
  refreshPositions();
  if(reduce)render(0,0,true);
 }
 function reset(){
  focusId='';travelUntil=0;refreshPositions();
  if(reduce)render(0,0,true);
 }
 function dispose(){
  pause();disposed=true;observer?.disconnect();
  window.removeEventListener('resize',resize);
  document.removeEventListener('visibilitychange',visibility);
  canvas.remove();
 }
 function visibility(){if(document.hidden)pause();else if(!hub.hidden)activate();}
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;
 observer?.observe(hub);
 window.addEventListener('resize',resize,{passive:true});
 document.addEventListener('visibilitychange',visibility);
 resize();
 if(!hub.hidden)activate();
 window.MarketCosmicFX=Object.freeze({
  open:activate,close:pause,travel,reset,stop:dispose,
  get renderer(){return 'canvas2d';},
  get frameCount(){return renderCount;},
  get cometCount(){return comets.length;},
  version:'30.0.0'
 });
})();
