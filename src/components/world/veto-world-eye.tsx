import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowUpRight, Compass, Globe2, Pause, Play, RotateCcw, ShieldCheck, ZoomIn, ZoomOut } from "lucide-react";
import { WORLD_LAND_RINGS } from "./veto-earth-land";
import { loadEarthImagery, type EarthImagery } from "./veto-earth-imagery";
import { renderTexturedEarth } from "./veto-earth-shader";
import { createEyeWebGlobe, type EyeGlobeRenderer } from "./veto-earth-webgl";
import { eyeGeometry } from "./veto-earth-layout";
import { WorldPolicyDesk } from "./world-policy-desk";
import type { PolicyPublication } from "@/domain/world-policy-evidence";
import { useWorldEvents, eventMarketResearchLens, type WorldEvent, type WorldEventCategory } from "./use-world-events";
import { WorldEventsDesk, type EventCategoryFilter, EVENT_COLORS } from "./world-events-desk";
import { EyeEventRadar } from "./eye-event-radar";
import { VetoEyeLiteDesk } from "@/components/charts/veto-eye-lite-desk";
import { VetoEyeGlobeBriefing } from "@/components/charts/veto-eye-globe-briefing";
import type { EyeLiveContext } from "@/domain/eye-lite-context";
import type { EyeMarketReport,EyeMarketSymbol } from "@/domain/eye-lite-market";
import { VetoEyeMarketLens,VetoEyeHubLens } from "@/components/charts/veto-eye-market-lens";
import "@/components/charts/veto-eye-globe-briefing.css";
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
  { id:"mum", en:"Mumbai", ru:"Мумбаи", lon:72.8777, lat:19.0760, roleEn:"India equity and financial services hub", roleRu:"Финансовый центр Индии" },
  { id:"sha", en:"Shanghai", ru:"Шанхай", lon:121.4737, lat:31.2304, roleEn:"Chinese financial markets", roleRu:"Финансовый центр Китая" },
  { id:"sel", en:"Seoul", ru:"Сеул", lon:126.9780, lat:37.5665, roleEn:"South Korean capital markets", roleRu:"Рынки капитала Южной Кореи" },
  { id:"tor", en:"Toronto", ru:"Торонто", lon:-79.3832, lat:43.6532, roleEn:"Canadian financial center", roleRu:"Финансовый центр Канады" },
  { id:"sao", en:"São Paulo", ru:"Сан-Паулу", lon:-46.6333, lat:-23.5505, roleEn:"Brazilian financial center", roleRu:"Финансовый центр Бразилии" },
  { id:"jhb", en:"Johannesburg", ru:"Йоханнесбург", lon:28.0473, lat:-26.2041, roleEn:"South African financial center", roleRu:"Финансовый центр ЮАР" },
  { id:"riy", en:"Riyadh", ru:"Эр-Рияд", lon:46.6753, lat:24.7136, roleEn:"Saudi financial market hub", roleRu:"Финансовый центр Саудовской Аравии" },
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
  x:number,y:number,r:number,view:View,mask:Mask,obsidian=false,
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
      if(obsidian){
        const tone=land?(coast?126:66):12;
        out[k]=Math.round(tone*lit+(land?18:5));
        out[k+1]=Math.round(tone*lit+(land?18:5));
        out[k+2]=Math.round(tone*lit+(land?20:7));
      }else if(land){
        out[k]=Math.round((coast?102:30)*lit+12);
        out[k+1]=Math.round((coast?181:102)*lit+11);
        out[k+2]=Math.round((coast?181:123)*lit+13);
      }else{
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
  ctx.shadowColor=obsidian?"rgba(80,80,84,.30)":"rgba(48,163,204,.54)";
  ctx.shadowBlur=35;
  ctx.beginPath();ctx.arc(x,y,r,0,PI*2);
  ctx.fillStyle=obsidian?"#0a0a0c":"#0c344b";ctx.fill();
  ctx.shadowBlur=0;
  ctx.drawImage(tile,x-r,y-r,r*2,r*2);
  ctx.strokeStyle=obsidian?"rgba(145,145,149,.30)":"rgba(144,207,226,.36)";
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

function drawWorld(canvas:HTMLCanvasElement,view:View,size:Size,selected:string,events:readonly WorldEvent[],selectedEventId:string|null,policyDocs:readonly PolicyPublication[],activePolicyId:string|null,imagery:EarthImagery,quality:number,webglActive:boolean,obsidian=false,ru=false){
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
  bg.addColorStop(0,obsidian?"#0a0a0c":"#080e16");bg.addColorStop(.55,obsidian?"#171719":"#101c2a");bg.addColorStop(1,obsidian?"#000000":"#071018");
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  // Stable starfield, drawn procedurally; no false event markers.
  for(let i=0;i<88;i++){
    const sx=((i*127.13+19)%w),sy=((i*71.41+17)%h);
    const opacity=.11+((i*17)%33)/170;
    ctx.fillStyle=(obsidian?"rgba(190,190,193,":"rgba(178,216,231,")+opacity.toFixed(3)+")";
    ctx.beginPath();ctx.arc(sx,sy,i%9===0?1.1:.5,0,PI*2);ctx.fill();
  }
  ctx.save();
  ctx.strokeStyle=obsidian?"rgba(150,150,154,.12)":"rgba(126,190,213,.085)";ctx.lineWidth=1;
  ctx.beginPath();ctx.ellipse(cx,cy,radius*1.28,radius*.43,-.24,0,PI*2);ctx.stroke();
  ctx.beginPath();ctx.ellipse(cx,cy,radius*1.21,radius*.54,.31,0,PI*2);ctx.stroke();
  ctx.restore();
  const textured=renderTexturedEarth(ctx,cx,cy,radius,view,imagery,new Date(),quality,obsidian);
  if(!textured) {
    // Never leave the public Eye blank when satellite imagery is unavailable.
    drawSphere(ctx,cx,cy,radius,view,landMask(),obsidian);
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
    ctx.fillStyle=obsidian?"rgba(170,170,174,.11)":"rgba(224,232,238,.09)";ctx.fill();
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
    ctx.fillStyle=obsidian?(active?"#f5f5f6":"#a0a0a4"):(active?"#ffe0af":"#f4c68d");ctx.strokeStyle=obsidian?"#681a2b":"#f4c68d";
    ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(p.x,p.y,active?7:5,0,PI*2);ctx.fill();
    ctx.beginPath();ctx.arc(p.x,p.y,active?21:13,0,PI*2);ctx.stroke();
    if(active){ctx.fillStyle=obsidian?"#f5f5f6":"#fff3db";ctx.font="700 11px system-ui";ctx.fillText(source==="FED_MONETARY"?(ru?"ФРС · ПУБЛИКАЦИЯ":"FED · PUBLISHER"):(ru?"ЕС · ПУБЛИКАЦИЯ":"EU · PUBLISHER"),p.x+18,p.y-16);}
    if(obsidian){
      const n=policyDocs.filter(doc=>doc.source===source).length;
      const label=source==="FED_MONETARY"?(ru?"ФРС":"FED"):(ru?"ЕС":"EU");
      const badge=label+"  ·  "+n+"  "+(ru?"ДОК.":"DOCS");
      ctx.font="750 10px ui-monospace,monospace";
      const width=Math.min(132,ctx.measureText(badge).width+20);
      const tx=Math.max(8,Math.min(w-width-8,p.x+12));
      const ty=Math.max(73,Math.min(h-35,p.y+16));
      ctx.fillStyle="rgba(23,23,25,.95)";
      ctx.strokeStyle=active?"#681a2b":"#555558";
      ctx.lineWidth=active?1.5:1;
      ctx.beginPath();ctx.roundRect(tx,ty,width,23,7);ctx.fill();ctx.stroke();
      ctx.fillStyle=active?"#f5f5f6":"#b5b5b8";
      ctx.textBaseline="middle";ctx.fillText(badge,tx+10,ty+11.5);
    }
    ctx.restore();
  }
  // Source-neutral geographical connections, never evidence of cash movement.
  if(obsidian){
    const origin=HUBS.find(h=>h.id===selected);
    if(origin){
      const a=project(origin.lon,origin.lat,view,cx,cy,radius);
      let links=0;
      for(const hub of HUBS){
        if(hub.id===origin.id||links>=6)continue;
        const b=project(hub.lon,hub.lat,view,cx,cy,radius);
        if(a.depth<.16||b.depth<.25)continue;
        const span=Math.hypot(b.x-a.x,b.y-a.y);
        if(span<18)continue;
        ctx.save();
        ctx.beginPath();ctx.moveTo(a.x,a.y);
        ctx.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2-Math.min(36,span*.12),b.x,b.y);
        ctx.strokeStyle="rgba(155,155,158,.25)";ctx.lineWidth=.9;
        ctx.setLineDash([2,6]);ctx.stroke();
        ctx.restore();links++;
      }
    }
  }
  const labels:{x:number;y:number}[]=[];
  for(const hub of [...HUBS].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected))) {
    const p=project(hub.lon,hub.lat,view,cx,cy,radius);
    if(p.depth<.035)continue;
    const active=hub.id===selected;
    ctx.save();
    if(obsidian){
      ctx.beginPath();ctx.arc(p.x,p.y,active?17:11,0,PI*2);
      ctx.fillStyle=active?"rgba(104,26,43,.21)":"rgba(187,187,190,.12)";ctx.fill();
      ctx.beginPath();ctx.arc(p.x,p.y,active?11:7.4,0,PI*2);
      ctx.strokeStyle=active?"rgba(104,26,43,.85)":"rgba(205,205,208,.55)";
      ctx.lineWidth=active?1.5:1;ctx.stroke();
    }
    ctx.beginPath();ctx.arc(p.x,p.y,active?5.2:3.8,0,PI*2);
    ctx.fillStyle=obsidian?(active?"#f5f5f6":"#b5b5b8"):(active?"#ffbba7":"#96d6de");ctx.fill();
    ctx.strokeStyle=obsidian?"#555558":"rgba(180,226,231,.7)";ctx.lineWidth=1.1;ctx.stroke();
    const topCities=["nyc","ldn","tyo","sgp","hkg","dxb","sha","mum","sao","fra"];
    if(active||obsidian&&(p.depth>.38&&(compact?topCities.includes(hub.id):true))){
      const name=(ru?hub.ru:hub.en).toUpperCase();
      const xx=p.x+10,yy=p.y-14;
      const textWidth=Math.max(38,name.length*(compact?5.2:5.7));
      const spaced=!labels.some(other=>Math.abs(other.x-xx)<Math.max(64,textWidth*.8)&&Math.abs(other.y-yy)<20);
      if((active||spaced)&&xx+textWidth<w-8&&yy>48&&yy<h-31){
        ctx.font=(active?"750 11px":compact?"600 9px":"650 10px")+" system-ui, sans-serif";
        ctx.textBaseline="middle";ctx.fillStyle=obsidian?(active?"#f5f5f6":"#b5b5b8"):(active?"#f9d6c7":"#bfd8e1");
        ctx.shadowColor="rgba(0,0,0,.95)";ctx.shadowBlur=6;
        ctx.fillText(name,xx,yy);labels.push({x:xx,y:yy});
      }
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
  ctx.fillText(obsidian?(ru?"VETO / ГЛОБАЛЬНЫЙ ОБЗОР":"VETO / OBSIDIAN EARTH"):"VETO EYE · GEOSPATIAL VIEW",pad+12,pad+36);
  if(obsidian){ctx.font="600 9px ui-monospace,monospace";ctx.fillStyle="rgba(210,210,213,.72)";
    ctx.fillText(ru?"● ФИНЦЕНТРЫ   ◉ РЕГУЛЯТОРЫ":"● MARKET HUBS   ◉ PUBLISHERS",pad+12,pad+52);}
  ctx.restore();
}

export function VetoWorldEye({
  ru,symbol,decisionCurrent,decisionLabel,publicMode=false,liteMode=false,workspaceVisible=true,context,contextReady=false,onContextInspect,marketReport,selectedMarket="BTC",
}:{
  ru:boolean;symbol:string;decisionCurrent:boolean;decisionLabel:string;publicMode?:boolean;liteMode?:boolean;workspaceVisible?:boolean;
  context?:EyeLiveContext;contextReady?:boolean;onContextInspect?:(id:string)=>void;
  marketReport?:EyeMarketReport;selectedMarket?:EyeMarketSymbol;
}){
  const canvas=useRef<HTMLCanvasElement|null>(null);
  const glCanvas=useRef<HTMLCanvasElement|null>(null);
  const gpu=useRef<EyeGlobeRenderer|null>(null);
  const currentPainter=useRef<()=>void>(()=>{});
  const pendingPaint=useRef<number|null>(null);
  const inertiaRaf=useRef<number|null>(null);
  const frame=useRef<View>(liteMode?{lon:0,lat:26,zoom:1.04}:{lon:39,lat:20,zoom:1});
  const pointer=useRef<{id:number;x:number;y:number;distance:number;lastTime:number;vx:number;vy:number}|null>(null);
  const [size,setSize]=useState<Size>({width:860,height:510});
  const [selected,setSelected]=useState(liteMode?"ldn":"dxb");
   const [liteLayer,setLiteLayer]=useState<"policy"|"world">("policy");
  const [spinning,setSpinning]=useState(false);
  const [zoom,setZoom]=useState(liteMode?1.04:1);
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
  const policyPins=(["FED_MONETARY","EU_SANCTIONS_GUIDANCE"] as const).map(source=>{
    const matching=visiblePolicyDocs.filter(d=>d.source===source).sort((a,b)=>b.publishedAt-a.publishedAt);
    return {source,doc:matching[0]??null,count:matching.length};
  }).filter(x=>x.doc!==null);
  const pending=feeds.every(f=>f.state==="loading");
  const allFailed=feeds.every(f=>f.state==="error");
  const partialFailure=feeds.some(f=>f.state==="error");
  const chosen=HUBS.find(x=>x.id===selected) ?? HUBS[0]!;
  // Frame-coalesced imperative paint: mouse motion never re-renders the entire
  // React event ledger. GPU updates orientation uniforms, not CPU pixels.
  const paint=()=>{
    if(pendingPaint.current!==null)return;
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
  useEffect(()=>()=>{stopInertia();if(pendingPaint.current!==null)window.cancelAnimationFrame(pendingPaint.current);},[]);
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
    const measure=()=>{if(!parent.clientWidth)return;const width=Math.max(1,Math.round(parent.clientWidth));const height=liteMode?(width<610?Math.min(460,Math.max(355,width*1.03)):Math.min(640,Math.max(500,width*.72))):(window.innerWidth<=740||width<610?415:640);setSize(old=>old.width===width&&old.height===height?old:{width,height});};
    measure();const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(measure):null;observer?.observe(parent);
    window.addEventListener("resize",measure,{passive:true});
    return()=>{observer?.disconnect();window.removeEventListener("resize",measure);};
  },[]);
  useEffect(()=>{
    const element=glCanvas.current;
    if(!element)return;
    const renderer=createEyeWebGlobe(element,imagery,landMask(),liteMode);
    gpu.current=renderer;
    paint();
    return()=>{
      if(gpu.current===renderer)gpu.current=null;
      renderer?.destroy();
    };
  },[imagery,liteMode]);
  useEffect(()=>{
    currentPainter.current=()=>{
      if(!workspaceVisible||document.hidden)return;
      const layout=eyeGeometry(size,frame.current.zoom);
      const renderer=gpu.current;
      const now=new Date();
      if(renderer)renderer.draw(size,frame.current,layout,now);
      const crispQuality=(spinning || dragging)?1:Math.min(1.85,Math.max(1.55,(window.devicePixelRatio||1)*.9));
      if(canvas.current)drawWorld(canvas.current,frame.current,size,selected,
        liteMode&&liteLayer==="policy"?[]:filteredEvents,selectedEventId,liteMode&&liteLayer==="world"?[]:visiblePolicyDocs,activePolicyId,imagery,crispQuality,!!renderer,liteMode,ru);
    };
    paint();
  },[size,selected,events,filter,selectedEventId,policyDocs,activePolicyId,replaySelection,imagery,spinning,dragging,liteMode,liteLayer,ru,workspaceVisible]);
  useEffect(()=>{
    if(!spinning||!workspaceVisible)return;
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){setSpinning(false);return;}
    let handle=0,last=0;
    const step=(now:number)=>{
      const dt=last?Math.min(now-last,48):16.67;
      last=now;
      frame.current.lon=normLon(frame.current.lon+.0047*dt);
      paint();
      handle=window.requestAnimationFrame(step);
    };
    handle=window.requestAnimationFrame(step);
    return()=>window.cancelAnimationFrame(handle);
  },[spinning,workspaceVisible]);
  useEffect(()=>{
    const pause=()=>{
      if(workspaceVisible&&!document.hidden){paint();return;}
      stopInertia();pointer.current=null;setDragging(false);setSpinning(false);
    };
    pause();document.addEventListener("visibilitychange",pause);
    return()=>document.removeEventListener("visibilitychange",pause);
  },[workspaceVisible]);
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
    frame.current.lon=normLon(publication.publisherLon);
    frame.current.lat=clamp(publication.publisherLat*.7,-65,65);
    paint();
  };
  const focusEvent=(observation:WorldEvent)=>{
    stopInertia();setDragging(false);setSpinning(false);
    setFilter("all");setActivePolicyId(null);setSelectedEventId(observation.id);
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
    window.requestAnimationFrame(()=>scrollEvidence("veto-eye-stage"));
  };
  const inspectRadarPolicy=(publication:PolicyPublication)=>{
    focusPolicy(publication);
    window.requestAnimationFrame(()=>scrollEvidence("veto-eye-stage"));
  };
  const down=(event:PointerEvent<HTMLCanvasElement>)=>{
    if(!workspaceVisible||pointer.current||!event.isPrimary)return;
    stopInertia();
    pointer.current={id:event.pointerId,x:event.clientX,y:event.clientY,distance:0,lastTime:event.timeStamp,vx:0,vy:0};
    setDragging(true);
    setSpinning(false);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move=(event:PointerEvent<HTMLCanvasElement>)=>{
    if(!pointer.current||pointer.current.id!==event.pointerId)return;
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
    if(pointer.current?.id!==event.pointerId)return;
    const tapped=event.type==="pointerup" && pointer.current.distance<7;
    const finalVelocity=pointer.current?{vx:pointer.current.vx,vy:pointer.current.vy,lastTime:pointer.current.lastTime}:null;
    pointer.current=null;
    if(!tapped&&finalVelocity&&event.type==="pointerup"&&event.timeStamp-finalVelocity.lastTime<105){
      startInertia(finalVelocity.vx,finalVelocity.vy);
    }else{
      setDragging(false);paint();
    }
    if(event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if(!tapped)return;
    const bounds=event.currentTarget.getBoundingClientRect();
    if(bounds.width<=0||bounds.height<=0)return;
    const x=(event.clientX-bounds.left)/bounds.width*size.width;
    const y=(event.clientY-bounds.top)/bounds.height*size.height;
    const {cx,cy,radius}=eyeGeometry(size,frame.current.zoom);
    if(liteMode&&liteLayer==="policy"){
      const source=visiblePolicyDocs.map(doc=>{
        const p=project(doc.publisherLon,doc.publisherLat,frame.current,cx,cy,radius);
        return {doc,depth:p.depth,distance:Math.hypot(x-p.x,y-p.y)};
      }).filter(a=>a.depth>.025&&a.distance<25).sort((a,b)=>a.distance-b.distance)[0];
      if(source){focusPolicy(source.doc);return;}
      if(liteLayer==="policy"){
        const hit=HUBS.map(hub=>{
          const p=project(hub.lon,hub.lat,frame.current,cx,cy,radius);
          return {hub,depth:p.depth,distance:Math.hypot(x-p.x,y-p.y)};
        }).filter(a=>a.depth>.025&&a.distance<23).sort((a,b)=>a.distance-b.distance)[0];
        if(hit){focus(hit.hub);return;}
      }
    }
    const nearest=(liteMode&&liteLayer==="policy"?[]:filteredEvents).map(e=>{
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
    frame.current=liteMode?{lon:0,lat:26,zoom:1.04}:{lon:39,lat:20,zoom:1};setZoom(liteMode?1.04:1);setSelected(liteMode?"ldn":"dxb");setSelectedEventId(null);setActivePolicyId(null);setSpinning(false);paint();
  };
  if(liteMode) return (
    <section id="veto-eye-world" className="vel-observatory" aria-label={ru?"Глобальная обсерватория VETO EYE":"VETO EYE global intelligence observatory"}>
      <div className="vel-observatory-layout">
        <div className="vel-globe-room">
          <div className="vel-globe-toolbar">
            <span><Globe2 size={15} aria-hidden="true"/> {ru?"ЗЕМЛЯ / ОБСИДИАН":"EARTH / OBSIDIAN"}</span>
            <span>{ru?"ГЕОГРАФИЯ ИСТОЧНИКОВ":"SOURCE GEOGRAPHY"}</span>
          </div>
          <div className="vel-globe-source-ribbon" aria-label={ru?"Проверенные издатели и слои карты":"Verified publishers and map layers"}>
            <span>{ru?"НА КАРТЕ":"ON GLOBE"}</span>
            {policyPins.map(({source,doc,count})=>doc?<button key={source} type="button"
              onClick={()=>{setLiteLayer("policy");focusPolicy(doc);}}
              title={ru?"Показать официальные публикации на глобусе":"Locate official publications on the globe"}>
              <i aria-hidden="true"/><strong>{source==="FED_MONETARY"?(ru?"ФРС":"FED"):(ru?"ЕС":"EU")}</strong>
              <small>{count} {ru?"док.":"docs"}</small>
            </button>:null)}
            {!policyPins.length?<small>{ru?"Источники обновляются; города доступны на карте":"Sources refreshing; financial centers remain selectable"}</small>:null}
            <div className="vel-globe-layer-buttons" role="group" aria-label={ru?"Показать слой":"Choose map layer"}>
              <button type="button" aria-pressed={liteLayer==="policy"} onClick={()=>{setLiteLayer("policy");setSelectedEventId(null);setActivePolicyId(null);}}>
                {ru?"Финансы":"Finance"}</button>
              <button type="button" aria-pressed={liteLayer==="world"} onClick={()=>{setLiteLayer("world");setSelectedEventId(null);setActivePolicyId(null);}}>
                {ru?"Природные события":"World events"}</button>
            </div>
          </div>
          <details className="vel-globe-hub-picker">
            <summary>{ru?"Финансовый центр":"Financial center"} <strong>{ru?chosen.ru:chosen.en}</strong></summary>
            <div className="vel-globe-hub-nav" role="group" aria-label={ru?"Финансовые центры":"Financial centers"}>
              {HUBS.map(hub=><button type="button" key={hub.id} aria-pressed={selected===hub.id&&!selectedEventId&&!activePolicyId} onClick={event=>{focus(hub);event.currentTarget.closest("details")?.removeAttribute("open");}}>{ru?hub.ru:hub.en}</button>)}
            </div>
          </details>
          <div className="veto-world-eye__canvas-wrap vel-globe-canvas" style={{height:size.height}}>
            <canvas ref={glCanvas} className="veto-world-eye__gpu-canvas" style={{height:size.height}} aria-hidden="true"/>
            <canvas ref={canvas} className="veto-world-eye__canvas" style={{height:size.height}}
              role="img" aria-label={ru?"Вращаемая Земля с финансовыми центрами и официальными публикациями":"Rotatable globe with financial centers and official publications"}
              onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}/>
            <div className="vel-globe-label"><span className="vel-pulse" aria-hidden="true"/>
              {liteLayer==="policy"?(ru?"ФИНАНСОВЫЕ СОБЫТИЯ":"FINANCIAL EVENTS"):(ru?"СОБЫТИЯ МИРА":"WORLD OBSERVATIONS")}
              <small>{ru?"Не торговые сигналы":"Not trading signals"}</small>
            </div>
            {marketReport?<VetoEyeMarketLens ru={ru} selected={selectedMarket} report={marketReport}/>:null}
            <div className="veto-world-eye__controls vel-globe-controls">
              <button type="button" aria-label={spinning?(ru?"Пауза":"Pause rotation"):(ru?"Вращать Землю":"Rotate Earth")} aria-pressed={spinning} onClick={()=>setSpinning(v=>!v)}>{spinning?<Pause size={16}/>:<Play size={16}/>}</button>
              <button type="button" aria-label={ru?"Приблизить":"Zoom in"} onClick={()=>changeZoom(.1)} disabled={zoom>=1.23}><ZoomIn size={16}/></button>
              <button type="button" aria-label={ru?"Отдалить":"Zoom out"} onClick={()=>changeZoom(-.1)} disabled={zoom<=.76}><ZoomOut size={16}/></button>
              <button type="button" aria-label={ru?"Сбросить вид":"Reset view"} onClick={reset}><RotateCcw size={16}/></button>
            </div>
            <div className="vel-globe-coordinates"><Compass size={13} aria-hidden="true"/> {Math.abs(chosen.lat).toFixed(1)}° {chosen.lat>=0?"N":"S"} · {Math.abs(chosen.lon).toFixed(1)}° {chosen.lon>=0?"E":"W"}</div>
          </div>
          <VetoEyeHubLens ru={ru} name={ru?chosen.ru:chosen.en}
            description={ru?chosen.roleRu:chosen.roleEn}
            publisherCount={visiblePolicyDocs.filter(doc=>Math.abs(normLon(doc.publisherLon-chosen.lon))<=4&&Math.abs(doc.publisherLat-chosen.lat)<=4).length}/>
          <div className="vel-briefing-strip">
            {context?<VetoEyeGlobeBriefing ru={ru} context={context} ready={contextReady}
              observations={visibleEvents} worldFeeds={feeds} policyCount={visiblePolicyDocs.length}
              layer={liteLayer} onChangeLayer={mode=>{setLiteLayer(mode);setSelectedEventId(null);setActivePolicyId(null);}}
              onSelectGeo={event=>{setLiteLayer("world");focusEvent(event);}}
              onInspect={onContextInspect??(()=>{})}/>:null}
          </div>
          <div className="vel-globe-under"><span>{ru?"Двигайте и приближайте глобус · нажимайте на точки":"Drag to rotate · tap a point to inspect"}</span><span>{liteLayer==="policy"?(ru?"Точки издателей и финансовые центры":"Publishers and financial hubs"):"NASA EONET · USGS"}</span></div>
        </div>
      </div>
      <details className="vel-evidence-details" id="veto-eye-stage">
        <summary>
          <ShieldCheck size={15} aria-hidden="true"/>
          <span>{ru?"Официальные публикации и точки на карте":"Official publications and map observations"}</span>
          <small>{ru?"Финансы":"Finance"} · {visiblePolicyDocs.length} &nbsp; {ru?"Мир":"World"} · {visibleEvents.length}</small>
          <span className="vel-evidence-chevron" aria-hidden="true">⌄</span>
        </summary>
        <VetoEyeLiteDesk ru={ru} mode={liteLayer} publications={visiblePolicyDocs} events={visibleEvents} feeds={feeds}
          selectedPolicy={chosenPolicy} selectedWorld={chosenEvent} selectedHub={selected}
          onPolicy={focusPolicy} onWorld={focusEvent} onHub={id=>{const hub=HUBS.find(x=>x.id===id);if(hub)focus(hub);}}
          onMode={mode=>{setLiteLayer(mode);setSelectedEventId(null);setActivePolicyId(null);}}/>
      </details>
      <div className="vel-policy-provider" aria-hidden="true">
        <WorldPolicyDesk ru={ru} onSelect={focusPolicy} onPublications={setPolicyDocs}
          replayWindow={replayWindow} selectedPolicyId={activePolicyId}/>
      </div>
    </section>
  );
  return (
    <section id="veto-eye-world" className="veto-world-eye" aria-label={ru?"Интерактивная карта мира VETO Eye":"VETO Eye interactive world map"}>
      <header className="veto-world-eye__head">
        <div>
          <span className="veto-world-eye__kicker"><Globe2 size={16} aria-hidden="true"/> VETO EYE / WORLD INTELLIGENCE</span>
          <h2>{ru?"Мир как единая система сигналов.":"A world of interconnected signals."}</h2>
          <p>{ru
            ?"Наблюдения NASA и USGS с настоящими координатами, поверх географии финансовых центров. Возможное влияние на рынок требует отдельной проверки."
            :"NASA and USGS observations with real coordinates, overlaid on global financial centers. Any market impact requires independent verification."}</p>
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
      <EyeEventRadar
        ru={ru}
        events={events}
        publications={policyDocs}
        selectedPeriod={replaySelection}
        onPeriod={selection=>{setReplaySelection(selection);setSelectedEventId(null);setActivePolicyId(null);}}
        onWorld={inspectRadarEvent}
        onPolicy={inspectRadarPolicy}
      />
      <div id="veto-eye-stage" className="veto-world-eye__stage">
        <div className="veto-world-eye__canvas-wrap">
          <canvas ref={glCanvas} className="veto-world-eye__gpu-canvas" style={{height:size.height}} aria-hidden="true" />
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
            onPointerCancel={release} onLostPointerCapture={release}
          />
          <span className="veto-world-eye__live-flag"><span aria-hidden="true"/> {pending?"LOADING SOURCES":allFailed?"SOURCES OFFLINE":partialFailure?"PARTIAL SOURCES":"NASA / USGS · OBSERVED EVENTS"}</span>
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
        <aside className="veto-world-eye__desk" aria-label={ru?"Финансовые центры":"Financial centers"}>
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
              <button type="button" onClick={()=>scrollEvidence("veto-eye-market-impact")}>
                {ru?"Проверить BTC / ETH до и после":"Inspect BTC / ETH before & after"} <ArrowUpRight size={15} aria-hidden="true"/>
              </button>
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
