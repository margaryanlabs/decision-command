import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowUpRight, Compass, Globe2, Pause, Play, RotateCcw, ShieldCheck, ZoomIn, ZoomOut } from "lucide-react";
import { WORLD_LAND_RINGS } from "./veto-earth-land";
import { loadEarthImagery, type EarthImagery } from "./veto-earth-imagery";
import { renderTexturedEarth } from "./veto-earth-shader";
import { createEyeWebGlobe, type EyeGlobeRenderer } from "./veto-earth-webgl";
import { compactEyeSurface, eyeGeometry, pinchEyeZoom } from "./veto-earth-layout";
import { WorldPolicyDesk } from "./world-policy-desk";
import type { PolicyPublication } from "@/domain/world-policy-evidence";
import { useWorldEvents, eventMarketResearchLens, type WorldEvent, type WorldEventCategory } from "./use-world-events";
import { WorldEventsDesk, type EventCategoryFilter, EVENT_COLORS } from "./world-events-desk";
import { EyeEventRadar } from "./eye-event-radar";
import { withinEyeWindow, eyeReplayWindow, type EyeReplaySelection } from "@/domain/eye-event-research";

type Hub = {
  id: string; en: string; ru: string; lon: number; lat: number;
  roleEn: string; roleRu: string;
};

/* Coordinates are static geographical references. They are NOT real-time
 * exchange outages, geopolitical incidents, capital flows or trade signals. */
const HUBS: readonly Hub[] = [
  { id:"nyc", en:"New York", ru:"Нью-Йорк", lon:-74.006, lat:40.713, roleEn:"US financial center", roleRu:"Финансовый центр США" },
  { id:"chi", en:"Chicago", ru:"Чикаго", lon:-87.630, lat:41.878, roleEn:"Derivatives market hub", roleRu:"Центр деривативных рынков" },
  { id:"ldn", en:"London", ru:"Лондон", lon:-0.128, lat:51.507, roleEn:"European financial hub", roleRu:"Европейский финансовый центр" },
  { id:"fra", en:"Frankfurt", ru:"Франкфурт", lon:8.683, lat:50.111, roleEn:"European market hub", roleRu:"Европейский рыночный центр" },
  { id:"dxb", en:"Dubai", ru:"Дубай", lon:55.270, lat:25.205, roleEn:"Middle East financial hub", roleRu:"Финансовый центр Ближнего Востока" },
  { id:"sgp", en:"Singapore", ru:"Сингапур", lon:103.820, lat:1.352, roleEn:"Asia-Pacific financial hub", roleRu:"Финансовый центр Азиатско-Тихоокеанского региона" },
  { id:"hkg", en:"Hong Kong", ru:"Гонконг", lon:114.169, lat:22.320, roleEn:"Asia financial hub", roleRu:"Азиатский финансовый центр" },
  { id:"tyo", en:"Tokyo", ru:"Токио", lon:139.692, lat:35.690, roleEn:"Japan financial hub", roleRu:"Финансовый центр Японии" },
  { id:"syd", en:"Sydney", ru:"Сидней", lon:151.209, lat:-33.869, roleEn:"Pacific markets hub", roleRu:"Центр рынков Тихоокеанского региона" },
];

type View = { lon: number; lat: number; zoom: number };
type Mask = { pixels: Uint8ClampedArray; width: number; height: number };
type Size = { width:number; height:number };
const PI = Math.PI;
const RAD = PI / 180;
const clamp = (v:number,a:number,b:number) => Math.max(a,Math.min(b,v));
const normLon = (v:number) => ((v+540)%360)-180;

let cachedMask: Mask | null = null;

/** An offline, deterministic Natural Earth land mask; no runtime map API. */
function landMask(): Mask {
  if (cachedMask) return cachedMask;
  const world = document.createElement("canvas");
  const w = 1152, h = 576;
  world.width = w; world.height = h;
  const ctx = world.getContext("2d", { willReadFrequently:true });
  if (!ctx) return {pixels:new Uint8ClampedArray(w*h*4),width:w,height:h};
  ctx.fillStyle = "#fff";
  for (const ring of WORLD_LAND_RINGS) {
    if (ring.length < 3) continue;
    const points: [number,number][] = [];
    for (const point of ring) {
      if (point.length < 2) continue;
      let x = ((point[0] ?? 0) + 180) / 360 * w;
      const y = (90 - (point[1] ?? 0)) / 180 * h;
      const last = points[points.length-1];
      if (last) {
        while (x-last[0] > w/2) x-=w;
        while (x-last[0] < -w/2) x+=w;
      }
      points.push([x,y]);
    }
    if (points.length<3) continue;
    for (const shift of [-w,0,w]) {
      ctx.beginPath();
      ctx.moveTo(points[0]![0]+shift,points[0]![1]);
      for (let i=1;i<points.length;i++)ctx.lineTo(points[i]![0]+shift,points[i]![1]);
      ctx.closePath();ctx.fill();
    }
  }
  cachedMask = {pixels:ctx.getImageData(0,0,w,h).data,width:w,height:h};
  return cachedMask;
}

function project(lon:number,lat:number,view:View,cx:number,cy:number,r:number) {
  const dl = (lon-view.lon)*RAD,phi=lat*RAD,rot=view.lat*RAD;
  const depth=Math.cos(rot)*Math.cos(phi)*Math.cos(dl)+Math.sin(rot)*Math.sin(phi);
  return {
    x: cx+r*Math.cos(phi)*Math.sin(dl),
    y: cy-r*(Math.cos(rot)*Math.sin(phi)-Math.sin(rot)*Math.cos(phi)*Math.cos(dl)),
    depth,
  };
}

function drawSphere(
  ctx: CanvasRenderingContext2D,
  x:number,y:number,r:number,view:View,mask:Mask,
) {
  const n=Math.max(1,Math.round(r*2));
  const tile=document.createElement("canvas");
  tile.width=n;tile.height=n;
  const tc=tile.getContext("2d");
  if(!tc)return;
  const data=tc.createImageData(n,n),out=data.data;
  const cx=n/2,rad=n/2,rot=view.lat*RAD,lon0=view.lon*RAD;
  const sinR=Math.sin(rot),cosR=Math.cos(rot),mp=mask.pixels,mw=mask.width,mh=mask.height;
  for(let row=0;row<n;row++){
    const yy=(cx-row)/rad;
    for(let col=0;col<n;col++){
      const xx=(col-cx)/rad,rr=xx*xx+yy*yy;
      if(rr>=1)continue;
      const z=Math.sqrt(1-rr);
      const lat=Math.asin(clamp(yy*cosR+z*sinR,-1,1));
      const lon=lon0+Math.atan2(xx,z*cosR-yy*sinR);
      const u=((lon/(2*PI)+.5)%1+1)%1;
      const v=clamp(.5-lat/PI,0,.999999);
      const sx=Math.floor(u*mw),sy=Math.floor(v*mh),p=(sy*mw+sx)*4;
      const land=(mp[p] ?? 0)>150;
      // Coastal rim: sample the land mask at approximately half a degree.
      const neighbor=((sy*mw+(sx+2)%mw)*4);
      const coast=land !== ((mp[neighbor] ?? 0)>150);
      const lit=clamp(.45 + Math.max(0,xx*-.32+yy*.40+z*.82)*.57,0,1.1);
      const ambient=clamp(.34+z*.7,0,1);
      const k=(row*n+col)*4;
      if(land){
        out[k]=Math.round((coast?102:30)*lit+12);
        out[k+1]=Math.round((coast?181:102)*lit+11);
        out[k+2]=Math.round((coast?181:123)*lit+13);
      } else {
        out[k]=Math.round(7*lit+8);
        out[k+1]=Math.round(48*lit+7);
        out[k+2]=Math.round(79*lit+12);
      }
      const night=.58+.42*ambient;
      out[k]=Math.round(out[k]! * night);
      out[k+1]=Math.round(out[k+1]! * night);
      out[k+2]=Math.round(out[k+2]! * night);
      out[k+3]=255;
    }
  }
  tc.putImageData(data,0,0);
  ctx.save();
  ctx.shadowColor="rgba(48,163,204,.54)";
  ctx.shadowBlur=35;
  ctx.beginPath();ctx.arc(x,y,r,0,PI*2);
  ctx.fillStyle="#0c344b";ctx.fill();
  ctx.shadowBlur=0;
  ctx.drawImage(tile,x-r,y-r,r*2,r*2);
  ctx.strokeStyle="rgba(144,207,226,.36)";
  ctx.lineWidth=1.4;
  ctx.beginPath();ctx.arc(x,y,r,0,PI*2);ctx.stroke();
  ctx.restore();
}

function drawGrid(ctx:CanvasRenderingContext2D,cx:number,cy:number,r:number,view:View) {
  const line=(coords:[number,number][])=>{
    ctx.beginPath();let open=false;
    for(const [lon,lat] of coords) {
      const p=project(lon,lat,view,cx,cy,r);
      if(p.depth>.005) {
        if(!open)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
        open=true;
      } else open=false;
    }
    ctx.stroke();
  };
  ctx.save();ctx.lineWidth=.65;ctx.strokeStyle="rgba(172,219,230,.16)";
  for(let lat=-60;lat<=60;lat+=30){
    const path:[number,number][]=[];for(let lon=-180;lon<=180;lon+=2)path.push([lon,lat]);line(path);
  }
  for(let lon=-180;lon<180;lon+=30){
    const path:[number,number][]=[];for(let lat=-89;lat<=89;lat+=2)path.push([lon,lat]);line(path);
  }
  ctx.restore();
}

function drawWorld(canvas:HTMLCanvasElement,view:View,size:Size,selected:string,events:readonly WorldEvent[],selectedEventId:string|null,policyDocs:readonly PolicyPublication[],activePolicyId:string|null,imagery:EarthImagery,quality:number,webglActive:boolean){
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const backingWidth=Math.max(1,Math.round(size.width*dpr));
  const backingHeight=Math.max(1,Math.round(size.height*dpr));
  if(canvas.width!==backingWidth)canvas.width=backingWidth;
  if(canvas.height!==backingHeight)canvas.height=backingHeight;
  const ctx=canvas.getContext("2d");if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const w=size.width,h=size.height,compact=w<610;
  const {cx,cy,radius}=eyeGeometry(size,view.zoom);
  ctx.clearRect(0,0,w,h);
  if(!webglActive){
  const bg=ctx.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,"#080e16");bg.addColorStop(.55,"#101c2a");bg.addColorStop(1,"#071018");
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  // Stable starfield, drawn procedurally; no false event markers.
  for(let i=0;i<88;i++){
    const sx=((i*127.13+19)%w),sy=((i*71.41+17)%h);
    const opacity=.11+((i*17)%33)/170;
    ctx.fillStyle="rgba(178,216,231,"+opacity.toFixed(3)+")";
    ctx.beginPath();ctx.arc(sx,sy,i%9===0?1.1:.5,0,PI*2);ctx.fill();
  }
  ctx.save();
  ctx.strokeStyle="rgba(126,190,213,.085)";ctx.lineWidth=1;
  ctx.beginPath();ctx.ellipse(cx,cy,radius*1.28,radius*.43,-.24,0,PI*2);ctx.stroke();
  ctx.beginPath();ctx.ellipse(cx,cy,radius*1.21,radius*.54,.31,0,PI*2);ctx.stroke();
  ctx.restore();
  const textured=renderTexturedEarth(ctx,cx,cy,radius,view,imagery,new Date(),quality);
  if(!textured) {
    // Never leave the public Eye blank when satellite imagery is unavailable.
    drawSphere(ctx,cx,cy,radius,view,landMask());
    drawGrid(ctx,cx,cy,radius,view);
  }
  } // GPU Earth supplies atmosphere, true depth and the entire background.

  // Only officially sourced, time-validated, geo-referenced events get event pins.
  for(const observation of events.slice(0,80)){
    const p=project(observation.longitude,observation.latitude,view,cx,cy,radius);
    if(p.depth<.025)continue;
    const active=observation.id===selectedEventId;
    const color=EVENT_COLORS[observation.category];
    ctx.save();
    ctx.beginPath();ctx.arc(p.x,p.y,active?15:8.5,0,PI*2);
    ctx.fillStyle="rgba(224,232,238,.09)";ctx.fill();
    ctx.beginPath();ctx.arc(p.x,p.y,active?5.7:3.4,0,PI*2);
    ctx.fillStyle=color;ctx.fill();
    ctx.strokeStyle="rgba(255,255,255,.6)";ctx.lineWidth=1.1;ctx.stroke();
    if(active){
      ctx.beginPath();ctx.arc(p.x,p.y,19,0,PI*2);
      ctx.strokeStyle=color;ctx.lineWidth=1.3;ctx.stroke();
    }
    ctx.restore();
  }
  // Gold markers are the institution's *publishing office*, not the
  // location of an incident or a proven price effect.
  for(const source of ["FED_MONETARY","EU_SANCTIONS_GUIDANCE"] as const){
    const published=policyDocs.find(doc=>doc.source===source);
    if(!published)continue;
    const p=project(published.publisherLon,published.publisherLat,view,cx,cy,radius);
    if(p.depth<.03)continue;
    const active=published.id===activePolicyId ||
      policyDocs.some(doc=>doc.id===activePolicyId&&doc.source===source);
    ctx.save();
    ctx.fillStyle=active?"#ffe0af":"#f4c68d";ctx.strokeStyle="#f4c68d";
    ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(p.x,p.y,active?7:5,0,PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(p.x,p.y,active?21:13,0,PI*2);ctx.stroke();
    if(active){ctx.fillStyle="#fff3db";ctx.font="700 11px system-ui";ctx.fillText(source==="FED_MONETARY"?"FED · PUBLISHER":"EU · PUBLISHER",p.x+18,p.y-16);}
    ctx.restore();
  }
  for(const hub of HUBS) {
    const p=project(hub.lon,hub.lat,view,cx,cy,radius);
    if(p.depth<.025)continue;
    const active=hub.id===selected;
    ctx.save();
    ctx.beginPath();ctx.arc(p.x,p.y,active?13:8,0,PI*2);
    ctx.fillStyle=active?"rgba(245,155,124,.14)":"rgba(110,213,230,.10)";ctx.fill();
    ctx.beginPath();ctx.arc(p.x,p.y,active?4.8:3.2,0,PI*2);
    ctx.fillStyle=active?"#ffbba7":"#96d6de";ctx.fill();
    ctx.strokeStyle=active?"#ffcbb9":"rgba(180,226,231,.7)";ctx.lineWidth=1.2;ctx.stroke();
    if(active) {
      ctx.strokeStyle="rgba(251,188,166,.72)";
      ctx.beginPath();ctx.arc(p.x,p.y,17,0,PI*2);ctx.stroke();
    }
    if(active || (w>640 && ["nyc","ldn","tyo","sgp"].includes(hub.id))){
      ctx.font=(active?"700 11px":"600 10px")+" system-ui, sans-serif";
      ctx.textBaseline="middle";ctx.fillStyle=active?"#f9d6c7":"#bfd8e1";
      ctx.fillText(hub.en.toUpperCase(),p.x+11,p.y-11);
    }
    ctx.restore();
  }
  // HUD styling and coordinate framing are deliberately informational.
  ctx.save();ctx.strokeStyle="rgba(175,204,218,.15)";ctx.lineWidth=1;
  const pad=compact?14:26;
  ctx.beginPath();ctx.moveTo(pad,pad+30);ctx.lineTo(pad,pad);ctx.lineTo(pad+30,pad);
  ctx.moveTo(w-pad-30,pad);ctx.lineTo(w-pad,pad);ctx.lineTo(w-pad,pad+30);
  ctx.moveTo(pad,h-pad-30);ctx.lineTo(pad,h-pad);ctx.lineTo(pad+30,h-pad);
  ctx.moveTo(w-pad-30,h-pad);ctx.lineTo(w-pad,h-pad);ctx.lineTo(w-pad,h-pad-30);ctx.stroke();
  ctx.font="600 10px ui-monospace, monospace";ctx.fillStyle="rgba(179,209,222,.67)";
  ctx.fillText("VETO EYE · GEOSPATIAL VIEW",pad+12,pad+36);
  ctx.restore();
}

export function VetoWorldEye({
  ru,symbol,decisionCurrent,decisionLabel,publicMode=false,worldOnly=false,compactLayout=false,
}:{
  ru:boolean;symbol:string;decisionCurrent:boolean;decisionLabel:string;publicMode?:boolean;worldOnly?:boolean;compactLayout?:boolean;
}){
  const canvas=useRef<HTMLCanvasElement|null>(null);
  const glCanvas=useRef<HTMLCanvasElement|null>(null);
  const gpu=useRef<EyeGlobeRenderer|null>(null);
  const currentPainter=useRef<()=>void>(()=>{});
  const pendingPaint=useRef<number|null>(null);
  const lastCpuPaint=useRef(0);
  const [webglEpoch,setWebglEpoch]=useState(0);
  const [webglLost,setWebglLost]=useState(false);
  const [renderMode,setRenderMode]=useState<"CHECKING"|"WEBGL"|"2D">("CHECKING");
  const inertiaRaf=useRef<number|null>(null);
  const frame=useRef<View>({lon:39,lat:20,zoom:1});
  const pointer=useRef<{x:number;y:number;distance:number;lastTime:number;vx:number;vy:number}|null>(null);
  const touchPoints=useRef<Map<number,{x:number;y:number}>>(new Map());
  const pinch=useRef<{distance:number;zoom:number}|null>(null);
  const [size,setSize]=useState<Size>(() => compactLayout ? compactEyeSurface(320) : {width:860,height:510});
  const [selected,setSelected]=useState("dxb");
  const [spinning,setSpinning]=useState(false);
  const [detailsOpen,setDetailsOpen]=useState(false);
  const [zoom,setZoom]=useState(1);
  const [dragging,setDragging]=useState(false);
  const [imagery,setImagery]=useState<EarthImagery>({blueMarble:null,cityLights:null});
  const {events,feeds,refreshing,refresh}=useWorldEvents();
  const [policyDocs,setPolicyDocs]=useState<PolicyPublication[]>([]);
  const [activePolicyId,setActivePolicyId]=useState<string|null>(null);
  const [filter,setFilter]=useState<EventCategoryFilter>("all");
  const [selectedEventId,setSelectedEventId]=useState<string|null>(null);
  const [replaySelection,setReplaySelection]=useState<EyeReplaySelection>("recent");
  const replayWindow=eyeReplayWindow(replaySelection);
  const visibleEvents=events.filter(e=>withinEyeWindow(e.observedAt,replayWindow));
  const visiblePolicyDocs=policyDocs.filter(e=>withinEyeWindow(e.publishedAt,replayWindow));
  const filteredEvents=visibleEvents.filter(e=>filter==="all" || e.category===filter);
  const chosenEvent=filteredEvents.find(e=>e.id===selectedEventId) ?? null;
  const chosenPolicy=visiblePolicyDocs.find(p=>p.id===activePolicyId) ?? null;
  const pending=feeds.length===0||feeds.every(f=>f.state==="loading");
  const allFailed=feeds.length>0&&feeds.every(f=>f.state==="error");
  const partialFailure=feeds.some(f=>f.state==="error");
  const chosen=HUBS.find(x=>x.id===selected) ?? HUBS[0]!;
  // Frame-coalesced imperative paint: mouse motion never re-renders the entire
  // React event ledger. GPU updates orientation uniforms, not CPU pixels.
  const paint=()=>{
    if(document.visibilityState==="hidden" || pendingPaint.current!==null)return;
    pendingPaint.current=window.requestAnimationFrame(()=>{
      pendingPaint.current=null;
      currentPainter.current();
    });
  };
  const stopInertia=()=>{
    if(inertiaRaf.current!==null){
      window.cancelAnimationFrame(inertiaRaf.current);
      inertiaRaf.current=null;
    }
  };
  useEffect(()=>{
    const onVisibility=()=>{
      if(document.visibilityState==="visible"){
        lastCpuPaint.current=0;
        // A source, size or camera change while hidden must be redrawn.
        paint();
        return;
      }
      // A hidden Telegram tab must never burn GPU/CPU on inertia.
      if(pendingPaint.current!==null){
        window.cancelAnimationFrame(pendingPaint.current);
        pendingPaint.current=null;
      }
      stopInertia();
      pointer.current=null;
      touchPoints.current.clear();
      pinch.current=null;
      setDragging(false);
    };
    document.addEventListener("visibilitychange",onVisibility);
    return()=>{
      document.removeEventListener("visibilitychange",onVisibility);
      stopInertia();
      if(pendingPaint.current!==null)window.cancelAnimationFrame(pendingPaint.current);
    };
  },[]);
  useEffect(()=>{
    let active=true;
    void loadEarthImagery().then(image=>{
      if(active)setImagery(image);
    });
    return()=>{active=false;};
  },[]);
  useEffect(()=>{
    const node=canvas.current;if(!node)return;
    const parent=node.parentElement;if(!parent)return;
    const measure=()=>{
      // The original Eye preserves its desktop geometry. In the Mini App,
      // measure the actual card width, not the outer browser viewport; canvas,
      // WebGL and hit targets share exactly one responsive drawing surface.
      const measured=Math.round(parent.getBoundingClientRect().width);
      if (measured<=0) return;
      const width=compactLayout ? measured : Math.max(250,measured);
      // Retain the original full-platform breakpoint contract unchanged.
      const height=window.innerWidth<=740||width<610?415:640;
      const compactHeight=compactLayout ? compactEyeSurface(width).height : height;
      setSize(old=>old.width===width&&old.height===compactHeight?old:{width,height:compactHeight});
    };
    measure();
    // Some embedded browsers and older WebViews omit ResizeObserver;
    // the window-resize listener is the safe fallback.
    const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(measure):null;
    observer?.observe(parent);
    window.addEventListener("resize",measure,{passive:true});
    return()=>{observer?.disconnect();window.removeEventListener("resize",measure);};
  },[compactLayout]);
  useEffect(()=>{
    const element=glCanvas.current;
    if(!element)return;
    // Browsers can evict a mobile WebGL context under memory pressure.
    // Hide the lost GPU surface and let the existing source-backed 2D
    // renderer draw until a restored context is recreated.
    const onLost=(event:Event)=>{
      event.preventDefault();
      gpu.current=null;
      setWebglLost(true);
      setRenderMode("2D");
      paint();
    };
    const onRestored=()=>{
      // Keep GPU hidden until the next effect has actually recreated
      // shaders and textures. Do not flash an empty WebGL canvas.
      setWebglEpoch(value=>value+1);
    };
    element.addEventListener("webglcontextlost",onLost);
    element.addEventListener("webglcontextrestored",onRestored);
    return()=>{
      element.removeEventListener("webglcontextlost",onLost);
      element.removeEventListener("webglcontextrestored",onRestored);
    };
  },[]);
  useEffect(()=>{
    const element=glCanvas.current;
    if(!element)return;
    const renderer=createEyeWebGlobe(element,imagery,landMask());
    gpu.current=renderer;
    setRenderMode(renderer?"WEBGL":"2D");
    // A failed recreation remains on the original 2D fallback.
    if(renderer)setWebglLost(false);
    paint();
    return()=>{
      if(gpu.current===renderer)gpu.current=null;
      renderer?.destroy();
    };
  },[imagery,webglEpoch]);
  useEffect(()=>{
    currentPainter.current=()=>{
      const layout=eyeGeometry(size,frame.current.zoom);
      const renderer=gpu.current;
      const now=new Date();
      if(!renderer && (spinning || inertiaRaf.current!==null)){
        // The existing CPU fallback may shade thousands of pixels per
        // frame; cap it around 25 FPS during motion on low-end Android.
        const tick=Date.now();
        if(tick-lastCpuPaint.current<40)return;
        lastCpuPaint.current=tick;
      }
      if(renderer)renderer.draw(size,frame.current,layout,now);
      const crispQuality=(spinning || dragging)?1:Math.min(1.85,Math.max(1.55,(window.devicePixelRatio||1)*.9));
      if(canvas.current)drawWorld(canvas.current,frame.current,size,selected,
        filteredEvents,selectedEventId,visiblePolicyDocs,activePolicyId,imagery,crispQuality,!!renderer);
    };
    paint();
  },[size,selected,events,filter,selectedEventId,policyDocs,activePolicyId,replaySelection,imagery,spinning,dragging]);
  useEffect(()=>{
    if(!spinning)return;
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){setSpinning(false);return;}
    let handle:number|null=null,last=0,disposed=false;
    const step=(now:number)=>{
      handle=null;
      if(disposed || document.visibilityState==="hidden")return;
      const dt=last?Math.min(now-last,48):16.67;
      last=now;
      frame.current.lon=normLon(frame.current.lon+.0047*dt);
      paint();
      handle=window.requestAnimationFrame(step);
    };
    const resume=()=>{
      if(disposed || document.visibilityState==="hidden" || handle!==null)return;
      last=0;handle=window.requestAnimationFrame(step);
    };
    document.addEventListener("visibilitychange",resume);
    window.addEventListener("focus",resume);
    resume();
    return()=>{
      disposed=true;
      document.removeEventListener("visibilitychange",resume);
      window.removeEventListener("focus",resume);
      if(handle!==null)window.cancelAnimationFrame(handle);
    };
  },[spinning]);
  const startInertia=(lonPerMs:number,latPerMs:number)=>{
    stopInertia();
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      Math.hypot(lonPerMs,latPerMs)<.018){
      setDragging(false);paint();return;
    }
    let last=0,lonSpeed=clamp(lonPerMs,-.27,.27),latSpeed=clamp(latPerMs,-.19,.19);
    const tick=(now:number)=>{
      const dt=last?Math.min(now-last,50):16.67;last=now;
      const friction=Math.exp(-dt/245);
      lonSpeed*=friction;latSpeed*=friction;
      frame.current.lon=normLon(frame.current.lon+lonSpeed*dt);
      frame.current.lat=clamp(frame.current.lat+latSpeed*dt,-65,65);
      paint();
      if(Math.hypot(lonSpeed,latSpeed)<.003){
        inertiaRaf.current=null;setDragging(false);paint();
        return;
      }
      inertiaRaf.current=window.requestAnimationFrame(tick);
    };
    inertiaRaf.current=window.requestAnimationFrame(tick);
  };
  const focusPolicy=(publication:PolicyPublication)=>{
    stopInertia();setDragging(false);setSpinning(false);setActivePolicyId(publication.id);setSelectedEventId(null);
    if(compactLayout)setDetailsOpen(true);
    frame.current.lon=normLon(publication.publisherLon);
    frame.current.lat=clamp(publication.publisherLat*.7,-65,65);
    paint();
  };
  const focusEvent=(observation:WorldEvent)=>{
    stopInertia();setDragging(false);setSpinning(false);
    setFilter("all");setActivePolicyId(null);setSelectedEventId(observation.id);
    if(compactLayout)setDetailsOpen(true);
    frame.current.lon=normLon(observation.longitude);
    frame.current.lat=clamp(observation.latitude*.7,-65,65);
    paint();
  };
  const focus=(hub:Hub)=>{
    stopInertia();setDragging(false);setSpinning(false);setSelectedEventId(null);setActivePolicyId(null);setSelected(hub.id);
    frame.current.lon=normLon(hub.lon);
    frame.current.lat=clamp(hub.lat*.62,-55,55);
    paint();
  };
  const scrollEvidence=(id:string)=>{
    const node=document.getElementById(id);
    if(!node)return;
    node.scrollIntoView({
      block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",
    });
  };
  const inspectRadarEvent=(observation:WorldEvent)=>{
    focusEvent(observation);
    // In mobile, bring the newly focused Earth into view rather than hiding it
    // by automatically scrolling past the globe to the details ledger.
    window.requestAnimationFrame(()=>scrollEvidence("veto-eye-stage"));
  };
  const inspectRadarPolicy=(publication:PolicyPublication)=>{
    focusPolicy(publication);
    window.requestAnimationFrame(()=>scrollEvidence("veto-eye-stage"));
  };
  const down=(event:PointerEvent<HTMLCanvasElement>)=>{
    stopInertia();
    if(compactLayout){
      touchPoints.current.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(touchPoints.current.size>=2){
        const [a,b]=Array.from(touchPoints.current.values());
        const distance=Math.hypot(a!.x-b!.x,a!.y-b!.y);
        pinch.current={distance:Math.max(1,distance),zoom:frame.current.zoom};
        pointer.current=null;
        setDragging(true);setSpinning(false);
        event.currentTarget.setPointerCapture(event.pointerId);
        return;
      }
    }
    pointer.current={x:event.clientX,y:event.clientY,distance:0,lastTime:event.timeStamp,vx:0,vy:0};
    setDragging(true);
    setSpinning(false);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move=(event:PointerEvent<HTMLCanvasElement>)=>{
    if(compactLayout&&touchPoints.current.has(event.pointerId)){
      touchPoints.current.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(touchPoints.current.size>=2){
        const [a,b]=Array.from(touchPoints.current.values());
        const distance=Math.hypot(a!.x-b!.x,a!.y-b!.y);
        if(pinch.current){
          frame.current.zoom=pinchEyeZoom(pinch.current.zoom,pinch.current.distance,distance);
          paint();
        }
        return;
      }
    }
    if(!pointer.current)return;
    const dx=event.clientX-pointer.current.x,dy=event.clientY-pointer.current.y;
    const dt=clamp(event.timeStamp-pointer.current.lastTime,8,65);
    const vx=clamp(-dx*.30/dt,-.27,.27),vy=clamp(dy*.22/dt,-.19,.19);
    pointer.current.vx=pointer.current.vx*.35+vx*.65;
    pointer.current.vy=pointer.current.vy*.35+vy*.65;
    pointer.current.distance+=Math.abs(dx)+Math.abs(dy);
    frame.current.lon=normLon(frame.current.lon-dx*.30);
    frame.current.lat=clamp(frame.current.lat+dy*.22,-65,65);
    pointer.current.x=event.clientX;pointer.current.y=event.clientY;
    pointer.current.lastTime=event.timeStamp;paint();
  };
  const release=(event:PointerEvent<HTMLCanvasElement>)=>{
    if(compactLayout){
      touchPoints.current.delete(event.pointerId);
      if(pinch.current){
        // Finishing a pinch must never accidentally select an event or start
        // momentum rotation; remaining finger can begin a fresh single drag.
        pinch.current=null;
        setZoom(frame.current.zoom);
        const remaining=Array.from(touchPoints.current.values())[0];
        pointer.current=remaining
          ? {x:remaining.x,y:remaining.y,distance:999,lastTime:event.timeStamp,vx:0,vy:0}
          : null;
        if(!remaining)setDragging(false);
        if(event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
        paint();return;
      }
    }
    const tapped=event.type==="pointerup" && pointer.current!==null && pointer.current.distance<7;
    const finalVelocity=pointer.current?{vx:pointer.current.vx,vy:pointer.current.vy,lastTime:pointer.current.lastTime}:null;
    pointer.current=null;
    if(!tapped&&finalVelocity&&event.type==="pointerup"&&event.timeStamp-finalVelocity.lastTime<105){
      startInertia(finalVelocity.vx,finalVelocity.vy);
    }else{
      setDragging(false);paint();
    }
    if(event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if(!tapped || !filteredEvents.length)return;
    const bounds=event.currentTarget.getBoundingClientRect();
    const x=(event.clientX-bounds.left)/bounds.width*size.width;
    const y=(event.clientY-bounds.top)/bounds.height*size.height;
    const {cx,cy,radius}=eyeGeometry(size,frame.current.zoom);
    const nearest=filteredEvents.map(e=>{
      const p=project(e.longitude,e.latitude,frame.current,cx,cy,radius);
      return {event:e,distance:Math.hypot(x-p.x,y-p.y),depth:p.depth};
    }).filter(e=>e.depth>.025 && e.distance<19).sort((a,b)=>a.distance-b.distance)[0];
    if(nearest)focusEvent(nearest.event);
  };
  const changeZoom=(delta:number)=>{
    stopInertia();setDragging(false);
    frame.current.zoom=clamp(frame.current.zoom+delta,.76,1.23);
    setZoom(frame.current.zoom);paint();
  };
  const reset=()=>{
    stopInertia();setDragging(false);
    frame.current={lon:39,lat:20,zoom:1};setZoom(1);setSelected("dxb");setSelectedEventId(null);setActivePolicyId(null);setSpinning(false);paint();
  };
  const radar=<EyeEventRadar
    ru={ru}
    events={events}
    publications={policyDocs}
    selectedPeriod={replaySelection}
    onPeriod={selection=>{setReplaySelection(selection);setSelectedEventId(null);setActivePolicyId(null);}}
    onWorld={inspectRadarEvent}
    onPolicy={inspectRadarPolicy}
  />;
  return (
    <section id="veto-eye-world" className="veto-world-eye" aria-label={ru?"Интерактивная карта мира VETO Eye":"VETO Eye interactive world map"}>
      <header className="veto-world-eye__head">
        <div>
          <span className="veto-world-eye__kicker"><Globe2 size={16} aria-hidden="true"/> VETO EYE / WORLD INTELLIGENCE</span>
          <h2>{compactLayout
            ? (ru?"VETO Eye · Мир и события":"VETO Eye · World & events")
            : (ru?"Мир как единая система сигналов.":"A world of interconnected signals.")}</h2>
          <p>{compactLayout
            ? (ru?"Вращай Землю одним пальцем, приближай двумя. События NASA и USGS — ниже. Это наблюдения, не торговые сигналы.":"Drag with one finger, pinch with two. NASA and USGS events are below. Observations are not trade signals.")
            : (ru
              ?"Наблюдения NASA и USGS с настоящими координатами, поверх географии финансовых центров. Возможное влияние на рынок требует отдельной проверки."
              :"NASA and USGS observations with real coordinates, overlaid on global financial centers. Any market impact requires independent verification.")}</p>
        </div>
        <div className="veto-world-eye__market" role="status" data-current={publicMode ? false : decisionCurrent}>
          {publicMode ? (
            <>
              <span>VETO EYE / PUBLIC ACCESS</span>
              <strong>{ru ? "Свободный просмотр" : "Open observatory"}</strong>
              <small>{ru ? "География и официальные публикации без входа в аккаунт. Частные решения и портфель не загружаются." : "Official geography and publications without an account. Private decisions and portfolios are never loaded."}</small>
            </>
          ) : (
            <>
              <span>{symbol} / VETO DECISION</span>
              <strong>{decisionCurrent?decisionLabel:(ru?"Нет текущего решения":"No current decision")}</strong>
              <small>{decisionCurrent?(ru?"Подтверждено Decision Engine":"Verified by Decision Engine"):(ru?"Последние состояния не являются сигналом":"Stored states are not trade signals")}</small>
            </>
          )}
        </div>
      </header>
      {!compactLayout ? radar : null}
      <div id="veto-eye-stage" className="veto-world-eye__stage">
        <div className="veto-world-eye__canvas-wrap">
          <canvas ref={glCanvas} className="veto-world-eye__gpu-canvas" style={{height:size.height,visibility:webglLost?"hidden":"visible"}} aria-hidden="true" />
          <canvas
            ref={canvas}
            className="veto-world-eye__canvas"
            // CSS height must exactly equal drawing height. Responsive fixed
            // heights distorted the orthographic circle into an oval.
            style={{height:size.height}}
            role="img"
            aria-label={ru?"Вращаемый глобус с девятью финансовыми центрами. Выберите город в списке для клавиатурного управления.":"Rotatable globe with nine financial hubs. Use city buttons to navigate by keyboard."}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={release}
            onPointerCancel={release}
          />
          <span className="veto-world-eye__live-flag"><span aria-hidden="true"/> {pending?"LOADING SOURCES":allFailed?"SOURCES OFFLINE":partialFailure?"PARTIAL SOURCES":visibleEvents.length>0?"NASA / USGS · OBSERVED EVENTS":visiblePolicyDocs.length>0?"POLICY · PUBLISHED SOURCES":"NO EVENTS IN WINDOW"}</span>
          <span className="veto-world-eye__render-mode" data-mode={renderMode}
            title={renderMode==="2D"?(ru?"Безопасный 2D-режим: WebGL не поддерживается или потерян":"Safe 2D mode: WebGL unavailable or lost"):undefined}>
            {renderMode==="WEBGL"?"3D / WEBGL":renderMode==="2D"?"2D / SAFE":"RENDER / CHECK"}
          </span>
          <div className="veto-world-eye__satellite-caption" aria-label={ru?"Сведения о поверхности Земли":"Earth surface attribution"}>
            <span className="veto-world-eye__satellite-dot" aria-hidden="true"/>
            <strong>{imagery.blueMarble?"SATELLITE COMPOSITE · NASA GSFC":"OFFLINE TERRAIN · NATURAL EARTH"}</strong>
            <small>{ru?"Историческая спутниковая текстура, не прямая трансляция":"Historical satellite mosaic · not live imagery"}</small>
          </div>
          <div className="veto-world-eye__controls" aria-label={ru?"Управление глобусом":"Globe controls"}>
            <button type="button" onClick={()=>setSpinning(v=>!v)} aria-label={spinning?(ru?"Остановить вращение":"Pause rotation"):(ru?"Включить вращение":"Play rotation")} aria-pressed={spinning} title="Auto rotate">{spinning?<Pause size={16}/>:<Play size={16}/>}</button>
            <button type="button" onClick={()=>changeZoom(.1)} aria-label={ru?"Приблизить":"Zoom in"} disabled={zoom>=1.23}><ZoomIn size={16}/></button>
            <button type="button" onClick={()=>changeZoom(-.1)} aria-label={ru?"Отдалить":"Zoom out"} disabled={zoom<=.76}><ZoomOut size={16}/></button>
            <button type="button" onClick={reset} aria-label={ru?"Сбросить вид":"Reset view"}><RotateCcw size={16}/></button>
          </div>
          <div className="veto-world-eye__coordinate"><Compass size={13} aria-hidden="true"/> {Math.abs(chosen.lat).toFixed(2)}° {chosen.lat>=0?"N":"S"} · {Math.abs(chosen.lon).toFixed(2)}° {chosen.lon>=0?"E":"W"}</div>
        </div>
        {compactLayout && (chosenEvent || chosenPolicy) ? <div className="veto-world-eye__selected-peek" role="status">
          <div><span>{chosenEvent ? (ru?"СОБЫТИЕ НА ЗЕМЛЕ":"EARTH EVENT") : (ru?"ПУБЛИКАЦИЯ":"OFFICIAL BULLETIN")}</span>
            <strong>{chosenEvent?.title ?? chosenPolicy?.title}</strong>
            <small>{chosenEvent ? chosenEvent.source : (ru?"Официальный документ":"Official source")}</small>
          </div>
          <button type="button" onClick={()=>scrollEvidence("veto-eye-details")}>
            {ru?"Подробнее":"Details"} <ArrowUpRight size={14} aria-hidden="true"/>
          </button>
        </div> : null}
        {compactLayout ? <div className="veto-world-eye__mobile-hubs" aria-label={ru?"Выбрать регион на глобусе":"Choose a world region"}>
          <div className="veto-world-eye__mobile-hubs-head">
            <strong>{ru?"Куда посмотреть?":"Explore the world"}</strong>
            <span>{ru?"Поворот — палец · масштаб — два":"Drag to rotate · pinch to zoom"}</span>
          </div>
          <div className="veto-world-eye__mobile-hubs-track">
            {HUBS.map(hub=><button type="button" key={hub.id} onClick={()=>focus(hub)}
              aria-pressed={selected===hub.id} title={ru?hub.roleRu:hub.roleEn}>
              <span aria-hidden="true"/>{ru?hub.ru:hub.en}
            </button>)}
          </div>
        </div> : null}
        {compactLayout ? <div className="veto-world-eye__mobile-radar">{radar}</div> : null}
        {compactLayout ? <button type="button" className="veto-world-eye__details-toggle"
          onClick={()=>setDetailsOpen(open=>!open)} aria-expanded={detailsOpen}
          aria-controls="veto-eye-details">
          <span><strong>{ru?"Источники, города и детали":"Sources, cities and details"}</strong>
          <small>{events.length} NASA / USGS · {policyDocs.length} {ru?"публикаций":"bulletins"}</small></span>
          <span className="veto-world-eye__details-chevron" aria-hidden="true">{detailsOpen?"−":"+"}</span>
        </button> : null}
        <aside id={compactLayout?"veto-eye-details":undefined} hidden={compactLayout&&!detailsOpen}
          className="veto-world-eye__desk" aria-label={ru?"Финансовые центры":"Financial centers"}>
          <div className="veto-world-eye__desk-label">{ru?"ГЕОГРАФИЧЕСКИЕ ОРИЕНТИРЫ":"GEOGRAPHIC REFERENCE"}</div>
          {chosenEvent ? (
            <div className="veto-world-eye__selected-evidence" role="region"
              aria-label={ru?"Выбранное наблюдение":"Selected sourced observation"}>
              <span><ShieldCheck size={14} aria-hidden="true"/>
                {ru?"НАБЛЮДЕНИЕ · ИСТОЧНИК":"OBSERVATION · SOURCE"} · {chosenEvent.source}
              </span>
              <strong>{chosenEvent.title}</strong>
              <small>{new Date(chosenEvent.observedAt).toISOString().slice(0,16).replace("T"," ")} UTC ·
                {" "}{chosenEvent.latitude.toFixed(2)}°, {chosenEvent.longitude.toFixed(2)}°</small>
              <p>{eventMarketResearchLens(chosenEvent.category,ru)}</p>
              {!worldOnly ? <button type="button" onClick={()=>scrollEvidence("veto-eye-market-impact")}>
                {ru?"Проверить BTC / ETH до и после":"Inspect BTC / ETH before & after"} <ArrowUpRight size={15} aria-hidden="true"/>
              </button> : null}
              <a href={chosenEvent.sourceUrl} target="_blank" rel="noopener noreferrer">
                {ru?"Официальная публикация":"Official observation"} <ArrowUpRight size={13} aria-hidden="true"/>
              </a>
            </div>
          ) : chosenPolicy ? (
            <div className="veto-world-eye__selected-evidence" role="region"
              aria-label={ru?"Выбранный документ":"Selected official bulletin"}>
              <span>{ru?"ПУБЛИКАЦИЯ РЕГУЛЯТОРА":"OFFICIAL POLICY BULLETIN"}</span>
              <strong>{chosenPolicy.title}</strong>
              <small>{new Date(chosenPolicy.publishedAt).toISOString().slice(0,16).replace("T"," ")} UTC</small>
              <button type="button" onClick={()=>scrollEvidence("veto-eye-policy")}>
                {ru?"Исследовать документ":"Inspect source bulletin"} <ArrowUpRight size={15} aria-hidden="true"/>
              </button>
              <a href={chosenPolicy.sourceUrl} target="_blank" rel="noopener noreferrer">
                {ru?"Первоисточник":"Official source"} <ArrowUpRight size={13} aria-hidden="true"/>
              </a>
            </div>
          ) : null}
          <div className="veto-world-eye__source-depth">
            <span>INTELLIGENCE DEPTH / SOURCE LEDGER</span>
            <strong>{ru?"Земля связана с подтверждёнными публикациями":"Earth linked to traceable observations"}</strong>
            <div className="veto-world-eye__depth-stats">
              <div><strong>{events.length}</strong><small>{ru?"NASA / USGS событий":"NASA / USGS observations"}</small></div>
              <div><strong>{policyDocs.length}</strong><small>{ru?"Документов регуляторов":"Official policy releases"}</small></div>
            </div>
            <small>{ru
              ?"Числа берутся только из доступных источников; местоположение само по себе не является торговым сигналом."
              :"Counts come only from available sources. Location alone is never a trading signal."}</small>
          </div>
          <div className="veto-world-eye__city-list">
            {HUBS.map((hub,index)=>(
              <button type="button" key={hub.id} onClick={()=>focus(hub)} aria-pressed={selected===hub.id}
                className={"veto-world-eye__city"+(selected===hub.id?" is-selected":"")}>
                <span>{String(index+1).padStart(2,"0")}</span>
                <strong>{ru?hub.ru:hub.en}</strong>
                <ArrowUpRight size={14} aria-hidden="true"/>
              </button>
            ))}
          </div>
          <div className="veto-world-eye__focus" aria-live="polite">
            <span><ShieldCheck size={14} aria-hidden="true"/> {ru?"ВЫБРАННЫЙ ЦЕНТР":"SELECTED HUB"}</span>
            <strong>{ru?chosen.ru:chosen.en}</strong>
            <small>{ru?chosen.roleRu:chosen.roleEn}</small>
            <p>{ru?"Точка показывает местоположение, а не сделку, поток капитала или подтверждённое событие.":"This pin identifies a location, not a trade, capital flow or verified event."}</p>
          </div>
        </aside>
      </div>
      <WorldEventsDesk
        ru={ru}
        events={visibleEvents}
        feeds={feeds}
        refreshing={refreshing}
        onRefresh={refresh}
        filter={filter}
        onFilter={(value)=>{setFilter(value);setSelectedEventId(null);}}
        selectedEvent={chosenEvent}
        onSelect={focusEvent}
        worldOnly={worldOnly}
      />
      <WorldPolicyDesk ru={ru} onSelect={focusPolicy} onPublications={setPolicyDocs}
        replayWindow={replayWindow} selectedPolicyId={activePolicyId} />
      <footer className="veto-world-eye__foot">
        <span>{ru?"Крутите глобус пальцем или мышью, либо выберите город справа.":"Drag to rotate, or select a city from the list."}</span>
        <span>{ru?"Изображения: NASA GSFC Blue Marble / Earth at Night · исторические композиты; запасная география Natural Earth":"Imagery: NASA GSFC Blue Marble / Earth at Night · historical composites; Natural Earth offline fallback"}</span>
      </footer>
    </section>
  );
}
