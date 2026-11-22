/**
 * HELIX Nexus / cinematic renderer v2.
 * Original native-WebGL2 geometry: three-dimensional tubular metal strands,
 * machined orbital rings, shield segments, globe, memory lattice, flowing
 * source particles. Never substitutes simulated exchange quotes or trades.
 */
import { useEffect, useRef } from "react";

type V3 = [number, number, number];
type RGB = [number, number, number];
type GroupName = "reactor" | "armor" | "blades" | "precision" | "chrome" | "burgundy" | "rungs" | "orbits" | "shield" | "execution" | "memories" | "innerSignal" | "innerReason" | "innerRisk" | "innerMemory" | "globe" | "links" | "stars";
type Mesh = { name: GroupName; values: number[]; buffer: WebGLBuffer | null; count: number; primitive: number };
type GL = WebGL2RenderingContext;

const frost: RGB = [.85, .92, .96];
const steel: RGB = [.53, .62, .70];
const wine: RGB = [.65, .16, .27];
const ruby: RGB = [.91, .30, .40];
const ice: RGB = [.34, .75, .88];
const green: RGB = [.44, .86, .69];
const gold: RGB = [1, .61, .27];
const sources: V3[] = [
  // Badge order matches the scene: Binance · Bybit · OKX · Hyperliquid.
  [-2.63,1.17,-.6],[2.65,.99,-.5],
  [-2.62,-1.17,.2],[2.65,-1.08,.2],
  // Unbranded contextual information nodes.
  [-.8,1.83,-1.1],[1.12,-1.81,-1.2],
];
function add(a: V3,b: V3): V3 {return [a[0]+b[0],a[1]+b[1],a[2]+b[2]];}
function sub(a: V3,b: V3): V3 {return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
function scale(a: V3,s:number): V3{return [a[0]*s,a[1]*s,a[2]*s];}
function cross(a:V3,b:V3):V3{return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function normalize(a:V3):V3{const r=Math.hypot(...a)||1;return scale(a,1/r);}
function vertex(out:number[],p:V3,n:V3,c:RGB){out.push(...p,...n,...c);}
function tri(out:number[],a:V3,b:V3,c:V3,n:V3,color:RGB){vertex(out,a,n,color);vertex(out,b,n,color);vertex(out,c,n,color);}
function line(out:number[],a:V3,b:V3,c:RGB){
  out.push(...a,...c,...b,...c);
}
function point(out:number[],a:V3,c:RGB){out.push(...a,...c);}
function tube(out:number[],path:(u:number)=>V3,steps:number,radius:number,color:RGB,start=0,end=1,facets=12){
  // Evaluate the local tangent at both endpoints so adjacent segments share
  // normals. Flat segment normals caused visible metallic strobing/ribbing.
  const basis=(t:number)=>{
    const epsilon=Math.min(.0007,(end-start)/(steps*10));
    const before=path(Math.max(start,t-epsilon));
    const after=path(Math.min(end,t+epsilon));
    const tangent=normalize(sub(after,before));
    const reference:V3=Math.abs(tangent[1])>.96?[1,0,0]:[0,1,0];
    const side=normalize(cross(tangent,reference));
    const up=normalize(cross(tangent,side));
    return {side,up};
  };
  for(let i=0;i<steps;i++){
    const t0=start+(end-start)*i/steps,t1=start+(end-start)*(i+1)/steps;
    const p0=path(t0),p1=path(t1);
    const b0=basis(t0),b1=basis(t1);
    for(let k=0;k<facets;k++){
      const a=k*Math.PI*2/facets,b=(k+1)*Math.PI*2/facets;
      const nA0=add(scale(b0.side,Math.cos(a)),scale(b0.up,Math.sin(a)));
      const nB0=add(scale(b0.side,Math.cos(b)),scale(b0.up,Math.sin(b)));
      const nA1=add(scale(b1.side,Math.cos(a)),scale(b1.up,Math.sin(a)));
      const nB1=add(scale(b1.side,Math.cos(b)),scale(b1.up,Math.sin(b)));
      const a0=add(p0,scale(nA0,radius)),b0p=add(p0,scale(nB0,radius));
      const a1=add(p1,scale(nA1,radius)),b1p=add(p1,scale(nB1,radius));
      vertex(out,a0,nA0,color);vertex(out,a1,nA1,color);vertex(out,b0p,nB0,color);
      vertex(out,b0p,nB0,color);vertex(out,a1,nA1,color);vertex(out,b1p,nB1,color);
    }
  }
}
function sphere(out:number[],center:V3,r:number,color:RGB){
  const vertical=11,horizontal=16;
  const at=(lat:number,lon:number):V3=>{
    const a=lat*Math.PI/vertical,b=lon*2*Math.PI/horizontal;
    return add(center,[r*Math.sin(a)*Math.cos(b),r*Math.cos(a),r*Math.sin(a)*Math.sin(b)]);
  };
  for(let i=0;i<vertical;i++)for(let j=0;j<horizontal;j++){
    const a=at(i,j),b=at(i+1,j),c=at(i,j+1),d=at(i+1,j+1);
    vertex(out,a,normalize(sub(a,center)),color);vertex(out,b,normalize(sub(b,center)),color);vertex(out,c,normalize(sub(c,center)),color);
    vertex(out,c,normalize(sub(c,center)),color);vertex(out,b,normalize(sub(b,center)),color);vertex(out,d,normalize(sub(d,center)),color);
  }
}
const strand = (u:number,offset:number):V3=>[
  .73*Math.cos(4*Math.PI*u+offset),
  (u-.5)*3.45,
  .73*Math.sin(4*Math.PI*u+offset)+.45,
];
function orbit(u:number,r:number,t:number):V3{
  const a=u*Math.PI*2;
  const x=Math.cos(a)*r, y=Math.sin(a)*r*.71;
  return [x*Math.cos(t),y*Math.cos(t*.69)-x*Math.sin(t)*.23, .22+x*Math.sin(t)*.62+y*Math.sin(t*.69)];
}
function bezier(source:V3,u:number):V3{
  const k=1-u,a=scale(source,k*k*k);
  const b=scale([source[0]*.7,source[1]*.34,source[2]+.64],3*k*k*u);
  const c=scale([source[0]*.32,source[1]*.18,.96],3*k*u*u);
  return add(add(a,b),add(c,scale([0,0,.45],u*u*u)));
}
function buildGeometry(){
  const result: Record<GroupName,number[]> = {reactor:[],armor:[],blades:[],precision:[],chrome:[],burgundy:[],rungs:[],orbits:[],shield:[],execution:[],memories:[],innerSignal:[],innerReason:[],innerRisk:[],innerMemory:[],globe:[],links:[],stars:[]};
  // V4 / HELIX ARCHITECTURAL REACTOR.
  // Heavily engineered precision-metal geometry replaces the thin DNA
  // as the dominant visual silhouette. All parts are genuine lit triangle meshes.
  // Each layer has its own vertex normals; no fake 2D illustration.
  const darkMetal:RGB=[.11,.16,.21];
  const gunmetal:RGB=[.24,.30,.35];
  const platinum:RGB=[.80,.85,.91];
  const enamel:RGB=[.49,.09,.18];
  const face=(out:number[],a:V3,b:V3,c:V3,col:RGB)=>{
    const normal=normalize(cross(sub(b,a),sub(c,a)));
    tri(out,a,b,c,normal,col);
  };
  const plate=(out:number[],a:V3,b:V3,c:V3,d:V3,col:RGB)=>{
    face(out,a,b,c,col);face(out,a,c,d,col);
    face(out,c,b,a,col);face(out,d,c,a,col);
  };
  // Carbon/ceramic armored core and concentric machined internal bearing.
  sphere(result.reactor,[0,0,.46],.76,darkMetal);
  sphere(result.reactor,[0,0,.83],.40,[.21,.27,.33]);
  sphere(result.reactor,[0,0,1.00],.21,platinum);
  // A real axial shaft, collar rings and visible CNC fasteners.
  tube(result.precision,u=>[0,(u-.5)*2.7,.46],12,.11,gunmetal,0,1,14);
  for(const y of [-1.23,-.83,-.39,.39,.83,1.23]){
    tube(result.precision,u=>[.48*Math.cos(u*Math.PI*2),y,.46+.48*Math.sin(u*Math.PI*2)],120,.033,platinum,0,1,10);
    for(let bolt=0;bolt<8;bolt++){
      const t=bolt*Math.PI/4;
      sphere(result.precision,[Math.cos(t)*.49,y,Math.sin(t)*.49+.46],.035,bolt%2?gunmetal:platinum);
    }
  }
  // Thirty-two rigid armor plates with a three-dimensional taper.
  // These have actual beveled depth rather than merely colored lines.
  for(const y of [-.99,-.32,.35,1.02]){
    for(let k=0;k<12;k++){
      const center=k*Math.PI*2/12+(y+.99)*.14;
      const t0=center-.19,t1=center+.19;
      const point=(t:number,r:number,dy:number):V3=>[
        Math.cos(t)*r,y+dy,Math.sin(t)*r+.46];
      const backL=point(t0,.72,-.13),backR=point(t1,.72,-.13);
      const frontL=point(t0,.95,.13),frontR=point(t1,.95,.13);
      plate(result.armor,backL,backR,frontR,frontL,k%4===0?enamel:k%3===0?gunmetal:darkMetal);
      tube(result.precision,u=>point(t0+u*(t1-t0),.96,.13),3,.014,platinum,0,1,6);
    }
  }
  // Five semi-open architectural gimbals with machined polygonal staves:
  // more recognizable as a precision instrument than a generic DNA coil.
  for(let k=0;k<5;k++){
    const tilt=-.87+k*.39;
    const rad=1.23+k*.13;
    tube(result.blades,u=>orbit(u,rad,tilt),156,k===2?.072:.048,
      k===2?enamel:k%2?platinum:gunmetal,0,1,14);
    for(let pin=0;pin<10;pin++){
      const a=pin/10+k*.035;
      const p=orbit(a,rad,tilt);
      sphere(result.precision,p,.043,k%3===0?ruby:platinum);
    }
  }
  // Wide sweeping helical metal shrouds, machined as ribbon surfaces.
  // Two opposing flanges capture the core without a cartoon DNA appearance.
  for(let side=0;side<2;side++){
    for(let i=0;i<168;i++){
      const one=i/168,two=(i+1)/168;
      const at=(u:number,z:number):V3=>{
        const angle=u*Math.PI*3.4+side*Math.PI;
        const r=1.31+.08*Math.sin(3*u*Math.PI);
        return [Math.cos(angle)*r,(u-.5)*2.95+z,
                .46+Math.sin(angle)*r];
      };
      plate(result.blades,at(one,-.092),at(two,-.092),
        at(two,.092),at(one,.092),side===0?enamel:gunmetal);
    }
  }
  // Real concentric luminous channels on the hull: finely milled steel
  // in the idle stage, stage-specific glow inside shader illumination.
  for(let k=0;k<7;k++){
    const rad=.64+k*.135;
    tube(result.precision,u=>orbit(u,rad,-.2+k*.21),
      94,.009,k%3===0?ice:steel,0,1,7);
  }

  // An actual tubular, two-strand mechanical HELIX with lit 3D surfaces.
  tube(result.chrome,u=>strand(u,0),220,.088,frost);
  tube(result.burgundy,u=>strand(u,Math.PI),220,.093,wine);
  for(let i=1;i<17;i++){
    const u=i/17;
    const a=strand(u,0),b=strand(u,Math.PI),delta=sub(b,a);
    tube(result.rungs,t=>add(a,scale(delta,t)),1,.012,steel,0,1,7);
  }
  for(let i=0;i<6;i++){
    const u=(i+.5)/6;
    sphere(result.rungs,strand(u,0),.036,steel);
    sphere(result.rungs,strand(u,Math.PI),.036,ruby);
  }
  sphere(result.chrome,[0,0,.5],.22,[.19,.21,.25]);
  // Orbital structure: robust metallic rings, not hairline strokes.
  for(let ring=0;ring<3;ring++){
    const radius=2.01+ring*.23, tilt=-.39+ring*.41;
    tube(result.orbits,u=>orbit(u,radius,tilt),152,ring===1?.026:.016,ring===1?steel:[.29,.38,.43]);
    for(let j=0;j<5;j++){
      sphere(result.orbits,orbit(j/5+ring*.035,radius,tilt),.047,ring===1?ice:steel);
    }
  }
  // Segmented safety halo, only bright in Risk chapter.
  for(let i=0;i<32;i++){
    const a=i/32+.003,b=(i+1)/32-.008;
    tube(result.shield,u=>orbit(u,1.67,.23),7,.057,i%7===0?gold:i%4===0?green:steel,a,b,8);
  }
  // Separate green execution route: illustrates *authorized* action, not a
  // confirmed live trade. Distinct from the amber risk rejection halo.
  for(let i=0;i<16;i++){
    const a=i/16+.009,b=(i+1)/16-.012;
    tube(result.execution,u=>orbit(u,1.46,-.47),8,.035,green,a,b,10);
  }
  // Interactive X-ray: four genuine, independently lit geometry groups
  // inside the HELIX shell. These illustrate decision architecture,
  // never account telemetry or simulated execution.
  const internals: Array<{name:"innerSignal"|"innerReason"|"innerRisk"|"innerMemory";radius:number;tilt:number;color:RGB}> = [
    {name:"innerSignal",radius:.24,tilt:-.30,color:ice},
    {name:"innerReason",radius:.34,tilt:.59,color:frost},
    {name:"innerRisk",radius:.45,tilt:-.70,color:gold},
    {name:"innerMemory",radius:.56,tilt:.96,color:ruby},
  ];
  for(const layer of internals) {
    tube(result[layer.name],u=>orbit(u,layer.radius,layer.tilt),108,.027,layer.color,0,1,10);
    for(let k=0;k<3;k++)sphere(result[layer.name],orbit(k/3,layer.radius,layer.tilt),.055,layer.color);
  }
  sphere(result.innerSignal,[0,0,.43],.11,ice);
  // Memory archipelago.
  for(let i=0;i<18;i++){
    const theta=i*2.3999632297,rad=1.48+(i%5)*.18;
    const node:V3=[Math.cos(theta)*rad,(i%7-3)*.28,Math.sin(theta)*rad+.2];
    sphere(result.memories,node,.058,i%5===0?ruby:ice);
    const prev:V3=[Math.cos((i-1)*2.3999632297)*rad,(i%7-3)*.13,Math.sin((i-1)*2.3999632297)*rad+.2];
    line(result.links,node,prev,ice);
  }
  // Distant contextual globe, intentionally not a "live connections" claim.
  const latitude=(lat:number,a:number):V3=>[
    2.5*Math.cos(lat)*Math.cos(a), 2.5*Math.sin(lat),
    -1.78+2.5*Math.cos(lat)*Math.sin(a)];
  for(let lat=-4;lat<=4;lat++)for(let i=0;i<144;i++){
    const a=i*Math.PI*2/144,b=(i+1)*Math.PI*2/144;
    line(result.globe,latitude(lat*.20,a),latitude(lat*.20,b),[.21,.30,.35]);
  }
  for(let m=0;m<14;m++){
    const phi=m*Math.PI/14;
    for(let i=0;i<64;i++){
      const t=i*Math.PI/64,s=(i+1)*Math.PI/64;
      const p=(x:number):V3=>[2.5*Math.sin(x)*Math.cos(phi),2.5*Math.cos(x),-1.78+2.5*Math.sin(x)*Math.sin(phi)];
      line(result.globe,p(t),p(s),[.20,.28,.33]);
    }
  }
  for(const source of sources){
    point(result.stars,source,frost);
    for(let j=0;j<50;j++)line(result.links,bezier(source,j/50),bezier(source,(j+1)/50),ice);
  }
  // Stars and sampled-data ticks, no fictional prices.
  for(let i=0;i<260;i++){
    const phase=i*2.39996323,dist=2.25+(i%13)*.105;
    const yy=(i%31-15)/8.5;
    point(result.stars,[Math.cos(phase)*dist,yy,Math.sin(phase)*dist-.65],i%11===0?ice:steel);
  }
  return result;
}

const MESH_VS = `#version 300 es
precision highp float;
in vec3 aPosition; in vec3 aNormal; in vec3 aColor;
uniform float uTime,uAspect,uPointerX,uPointerY,uFrame,uStage,uLayer,uXray;
out vec3 vNormal,vColor,vPosition;
void main(){
 vec3 p=aPosition,n=aNormal;
 if(uLayer<2.5){p.xz*=1.0+.35*uXray;}
 float angle=uTime*.075+uPointerX*.17;
 float reasoning=clamp(1.0-abs(uStage-1.0),0.0,1.0);
 float remembering=clamp(uStage-3.0,0.0,1.0);
 float protecting=clamp(1.0-abs(uStage-2.0),0.0,1.0);
 if(uLayer<2.5){
   float spread=1.0+.19*reasoning-.19*remembering;
   p.xz*=spread;
   n.xz*=1.0+.05*reasoning;
 }
 if(uLayer>3.5&&uLayer<4.5){
   p.xz*=1.0+protecting*(.12+.028*sin(uTime*1.7));
 }
 if(uLayer>4.5){
   p.xyz*=1.0+.10*remembering+.035*remembering*sin(uTime*1.6);
 }
 float cs=cos(angle),sn=sin(angle);
 mat2 rot=mat2(cs,-sn,sn,cs);
 p.xz=rot*p.xz; n.xz=rot*n.xz;
 float tilt=.13+uPointerY*.11;
 mat2 rt=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt));
 p.yz=rt*p.yz;n.yz=rt*n.yz;
 float depth=4.4/(6.8-p.z);
 gl_Position=vec4(p.x*depth*uFrame/uAspect,p.y*depth*uFrame*.73,-p.z/11.5,1.0);
 vNormal=n;vColor=aColor;vPosition=p;
}`;
const MESH_FS = `#version 300 es
precision highp float;
in vec3 vNormal,vColor,vPosition;
uniform float uAlpha,uEmissive,uTime;
out vec4 outColor;
void main(){
 vec3 n=normalize(vNormal),eye=normalize(vec3(.05,.05,1.));
 vec3 k1=normalize(vec3(-.58,.70,1.)),k2=normalize(vec3(.74,-.31,.48));
 float kd=max(dot(n,k1),0.),fill=max(dot(n,k2),0.);
 float spec=pow(max(dot(reflect(-k1,n),eye),0.),44.);
 float sharp=pow(max(dot(reflect(-k2,n),eye),0.),95.);
 float rim=pow(1.-abs(dot(n,eye)),2.1);
 float chromium=.19+kd*.62+fill*.23;
 vec3 rgb=vColor*chromium+vec3(1.,.96,.98)*spec*.94+vec3(.46,.78,.94)*sharp*.65+vColor*rim*.35;
 rgb+=vColor*uEmissive;
 rgb=1.-exp(-rgb*1.29);
 outColor=vec4(rgb,uAlpha);
}`;
const PARTICLE_VS = `#version 300 es
precision highp float;
in vec3 aPosition; in vec3 aColor;
uniform float uTime,uAspect,uPointerX,uPointerY,uFrame,uPointSize;
out vec3 vColor;
void main(){
 vec3 p=aPosition;
 float theta=uTime*.075+uPointerX*.17;
 p.xz=mat2(cos(theta),-sin(theta),sin(theta),cos(theta))*p.xz;
 float tilt=.13+uPointerY*.11;
 p.yz=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*p.yz;
 float depth=4.4/(6.8-p.z);
 gl_Position=vec4(p.x*depth*uFrame/uAspect,p.y*depth*uFrame*.73,-p.z/11.5,1.);
 gl_PointSize=max(1.,uPointSize*depth);
 vColor=aColor;
}`;
const PARTICLE_FS = `#version 300 es
precision mediump float;
in vec3 vColor;uniform float uAlpha,uPoints;out vec4 outColor;
void main(){
 float coverage=1.;
 if(uPoints>.5){
  float d=length(gl_PointCoord*2.-1.);
  coverage=1.-smoothstep(.12,1.,d);
  if(d>=1.)discard;
 }
 outColor=vec4(vColor,uAlpha*coverage);
}`;

function shader(gl:GL,kind:number,source:string):WebGLShader|null {
 const s=gl.createShader(kind);if(!s)return null;
 gl.shaderSource(s,source);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);return null;}
 return s;
}
function program(gl:GL,vs:string,fs:string){
 const a=shader(gl,gl.VERTEX_SHADER,vs),b=shader(gl,gl.FRAGMENT_SHADER,fs);
 if(!a||!b){
   if(a)gl.deleteShader(a);
   if(b)gl.deleteShader(b);
   return null;
 }
 const prog=gl.createProgram();
 if(!prog){gl.deleteShader(a);gl.deleteShader(b);return null;}
 gl.attachShader(prog,a);gl.attachShader(prog,b);gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){
   gl.deleteProgram(prog);gl.deleteShader(a);gl.deleteShader(b);return null;
 }
 return {prog,shaders:[a,b]};
}
export function VetoHelixPremium3D({step,running,selectedSource,xray,xrayLayer}:{
  step:number;running:boolean;selectedSource:number|null;xray:boolean;xrayLayer:number;
}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const mode=useRef(step),active=useRef(running),pointer=useRef<V3>([0,0,0]);
 const selected=useRef<number|null>(selectedSource);
 const inspect=useRef(xray),inspectLayer=useRef(xrayLayer);
 const reveal=useRef(xray ? 1 : 0);
 const phase=useRef({from:step,to:step,t:1});
 const paint=useRef<(()=>void)|null>(null);
 const resume=useRef<(()=>void)|null>(null);
 const halt=useRef<(()=>void)|null>(null);
 useEffect(()=>{
   const previous=mode.current;
   mode.current=step;
   phase.current={from:previous,to:step,t:active.current ? 0 : 1};
   paint.current?.();
 },[step]);
 useEffect(()=>{selected.current=selectedSource;paint.current?.();},[selectedSource]);
 useEffect(()=>{
   inspect.current=xray;
   inspectLayer.current=xrayLayer;
   if(!active.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches){
     reveal.current=xray?1:0;
   }
   paint.current?.();
 },[xray,xrayLayer]);
 useEffect(()=>{
   active.current=running;
   if (!running) halt.current?.();
   paint.current?.();
   if (running) resume.current?.();
 },[running]);
 useEffect(()=>{
   const el=canvas.current;
   if(!el)return;
   let gl:GL|null=null;
   try{gl=el.getContext("webgl2",{alpha:true,antialias:true,depth:true,premultipliedAlpha:false,powerPreference:window.matchMedia("(max-width: 700px)").matches?"low-power":"high-performance"});}
   catch{return;}
   if(!gl)return;
   const ctx=gl;
   const meshProgram=program(ctx,MESH_VS,MESH_FS),particleProgram=program(ctx,PARTICLE_VS,PARTICLE_FS);
   if(!meshProgram||!particleProgram){
     for(const obj of [meshProgram,particleProgram]){
       if(obj){ctx.deleteProgram(obj.prog);obj.shaders.forEach(shader=>ctx.deleteShader(shader));}
     }
     return; // Rich vector illustration remains visible.
   }
   // Stable, non-null program aliases for nested animation callbacks.
   const readyMesh=meshProgram;
   const readyParticle=particleProgram;
   const uniformNames=["uTime","uAspect","uPointerX","uPointerY","uFrame","uAlpha","uStage","uLayer","uEmissive","uPoints","uPointSize","uXray"] as const;
   const cachedUniforms=new WeakMap<WebGLProgram,Record<string,WebGLUniformLocation|null>>();
   const cachedAttributes=new WeakMap<WebGLProgram,{position:number;normal:number;color:number}>();
   for(const program of [readyMesh.prog,readyParticle.prog]){
     const locations:Record<string,WebGLUniformLocation|null>={};
     for(const name of uniformNames)locations[name]=ctx.getUniformLocation(program,name);
     cachedUniforms.set(program,locations);
     cachedAttributes.set(program,{
       position:ctx.getAttribLocation(program,"aPosition"),
       normal:ctx.getAttribLocation(program,"aNormal"),
       color:ctx.getAttribLocation(program,"aColor"),
     });
   }
   const groups=buildGeometry();
   const names:GroupName[]=["globe","reactor","armor","blades","precision","chrome","burgundy","rungs","orbits","shield","execution","memories","innerSignal","innerReason","innerRisk","innerMemory","links","stars"];
   const meshes:Mesh[]=names.map(name=>{
     const values=groups[name],buffer=ctx.createBuffer();
     const isMesh=!["globe","links","stars"].includes(name);
     if(buffer){ctx.bindBuffer(ctx.ARRAY_BUFFER,buffer);ctx.bufferData(ctx.ARRAY_BUFFER,new Float32Array(values),ctx.STATIC_DRAW);}
     return {name,values,buffer,count:values.length/(isMesh?9:6),primitive:isMesh?ctx.TRIANGLES:name==="stars"?ctx.POINTS:ctx.LINES};
   });
   const streamBuffer=ctx.createBuffer();
   const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
   const mobile=window.matchMedia("(max-width: 700px)").matches;
   const fps=mobile?28:45;
   let observer:IntersectionObserver|undefined,resizeObserver:ResizeObserver|undefined;
   let frame=0,last=0,time=0,visible=false,valid=true;
   let stageBlend=step;
   let w=1,h=1;
   function resize(){
     const b=el!.getBoundingClientRect(),ratio=Math.min(window.devicePixelRatio||1,mobile?1.35:1.7);
     w=Math.max(1,b.width);h=Math.max(1,b.height);
     el!.width=Math.min(2200,Math.max(1,Math.round(w*ratio)));
     el!.height=Math.min(1400,Math.max(1,Math.round(h*ratio)));
     ctx.viewport(0,0,el!.width,el!.height);
     paint.current?.();
   }
   function bindMesh(group:Mesh){
      if(!group.buffer)return false;
      const isMesh=group.primitive===ctx.TRIANGLES;
      const prog=isMesh?readyMesh.prog:readyParticle.prog;
      ctx.useProgram(prog);
      ctx.bindBuffer(ctx.ARRAY_BUFFER,group.buffer);
      const attrs=cachedAttributes.get(prog);
      if(!attrs)return false;
      const stride=isMesh?36:24;
      if(attrs.position>=0){
        ctx.enableVertexAttribArray(attrs.position);
        ctx.vertexAttribPointer(attrs.position,3,ctx.FLOAT,false,stride,0);
      }
      if(isMesh&&attrs.normal>=0){
        ctx.enableVertexAttribArray(attrs.normal);
        ctx.vertexAttribPointer(attrs.normal,3,ctx.FLOAT,false,stride,12);
      }
      if(attrs.color>=0){
        ctx.enableVertexAttribArray(attrs.color);
        ctx.vertexAttribPointer(attrs.color,3,ctx.FLOAT,false,stride,isMesh?24:12);
      }
      return true;
   }
   function uniforms(prog:WebGLProgram,alpha:number,emissive=0,points=0,layer=-1){
     // Query uniform locations once when linking, not hundreds of times per frame.
     const locations=cachedUniforms.get(prog);
     if(!locations)return;
     const set=(name:string,value:number)=>ctx.uniform1f(locations[name]??null,value);
     set("uTime",time);
     set("uAspect",w/h);
     set("uPointerX",pointer.current[0]);
     set("uPointerY",pointer.current[1]);
     set("uFrame",mobile?.88:.73);
     set("uAlpha",alpha);
     set("uStage",stageBlend);
     set("uLayer",layer);
     set("uXray",reveal.current);
     set("uEmissive",emissive);
     set("uPoints",points);
     set("uPointSize",mobile?7.0:9.5);
   }
   function draw(){
     if(!valid)return;
     ctx.clearColor(0,0,0,0);ctx.clear(ctx.COLOR_BUFFER_BIT|ctx.DEPTH_BUFFER_BIT);
     ctx.enable(ctx.DEPTH_TEST);ctx.depthFunc(ctx.LESS);ctx.depthMask(true);
     ctx.enable(ctx.BLEND);ctx.blendFunc(ctx.SRC_ALPHA,ctx.ONE_MINUS_SRC_ALPHA);
     const focus=mode.current;
     const currentPhase=phase.current;
     const blend=currentPhase.t*currentPhase.t*(3-2*currentPhase.t);
     stageBlend=currentPhase.from+(currentPhase.to-currentPhase.from)*blend;
     const strength=(stage:number): Record<GroupName,number>=>({
       reactor:1,armor:.94,blades:.95,precision:.68,chrome:.14,burgundy:.10,rungs:.08,
       orbits:stage===1?.43:stage===2?.44:.26,
       shield:stage===2?.88:.07,execution:stage===3?.77:.035,
       memories:stage===4?.90:.05,
       innerSignal:reveal.current*(inspectLayer.current===0?1:.18),
       innerReason:reveal.current*(inspectLayer.current===1?1:.18),
       innerRisk:reveal.current*(inspectLayer.current===2?1:.18),
       innerMemory:reveal.current*(inspectLayer.current===3?1:.18),
       globe:stage===0?.09:.018,
       links:stage===0?.09:stage===4?.07:.025,stars:.26
     });
     const from=strength(currentPhase.from),to=strength(currentPhase.to);
     const weight={} as Record<GroupName,number>;
     for(const key of Object.keys(to) as GroupName[]){
       weight[key]=from[key]+(to[key]-from[key])*blend;
     }
     // Contextual globe and source data stay behind the physical HELIX core.
     // The previous additive foreground pass obscured the central sculpture.
     ctx.depthMask(false);
     ctx.blendFunc(ctx.SRC_ALPHA,ctx.ONE);
     for(const name of ["globe","links","stars"] as GroupName[]){
       const m=meshes.find(g=>g.name===name)!;
       if(!bindMesh(m))continue;
       uniforms(readyParticle.prog,weight[name],0,name==="stars"?1:0);
       ctx.drawArrays(m.primitive,0,m.count);
     }

     ctx.depthMask(true);
     ctx.blendFunc(ctx.SRC_ALPHA,ctx.ONE_MINUS_SRC_ALPHA);
     for(const name of ["reactor","armor","blades","precision","orbits","chrome","burgundy","rungs","shield","execution","memories","innerSignal","innerReason","innerRisk","innerMemory"] as GroupName[]){
       const m=meshes.find(g=>g.name===name)!;
       if(!bindMesh(m))continue;
       const innerIndex=["innerSignal","innerReason","innerRisk","innerMemory"].indexOf(name);
       const shell=["reactor","armor","blades","precision","chrome","burgundy","rungs"].includes(name);
       // In X-ray, the shell becomes translucent AND stops obscuring the core
       // in the depth buffer; active internal layers become independently visible.
       ctx.depthMask(!(reveal.current>.01 && (shell || (innerIndex>=0 && innerIndex!==inspectLayer.current))));
       const alpha=shell?weight[name]*(1-.8*reveal.current):weight[name];
       const emission=innerIndex>=0 && inspectLayer.current===innerIndex?.65:
         name==="shield"&&focus===2?.32:name==="execution"&&focus===3?.27:
         name==="memories"&&focus===4?.40:name==="burgundy"?.18:.05;
       uniforms(readyMesh.prog,alpha,emission,0,
         name==="chrome"||name==="reactor"||name==="armor"||name==="blades"||name==="precision"?0:name==="burgundy"?1:name==="rungs"?2:
         name==="orbits"?3:name==="shield"?4:name==="execution"?6:
         innerIndex>=0?7+innerIndex:5);
       ctx.drawArrays(m.primitive,0,m.count);
     }
     ctx.depthMask(false);
     ctx.blendFunc(ctx.SRC_ALPHA,ctx.ONE);
     if(streamBuffer){
       const moving:number[]=[];
       for(let i=0;i<sources.length;i++)for(let k=0;k<(mobile?5:12);k++){
         if(selected.current!==null && i!==selected.current)continue;
         const u=(time*(focus===0?.24:.10)+k/(mobile?5:12)+i*.13)%1;
         point(moving,bezier(sources[i]!,focus===3?1-(u<0?u+1:u):(u<0?u+1:u)),
           focus===2?gold:focus===4?ruby:focus===3?green:ice);
       }
       const temp:Mesh={name:"stars",values:[],buffer:streamBuffer,count:moving.length/6,primitive:ctx.POINTS};
       ctx.bindBuffer(ctx.ARRAY_BUFFER,streamBuffer);
       ctx.bufferData(ctx.ARRAY_BUFFER,new Float32Array(moving),ctx.DYNAMIC_DRAW);
       if(bindMesh(temp)){
         uniforms(readyParticle.prog,focus===0?1:.56,0,1);
         ctx.uniform1f(cachedUniforms.get(readyParticle.prog)?.["uPointSize"]??null,mobile?13:19);
         ctx.drawArrays(ctx.POINTS,0,temp.count);
       }
     }
     ctx.disable(ctx.BLEND);ctx.depthMask(true);
   }
   paint.current=draw;
   function loop(now:number){
     if(!visible||document.hidden||!valid||!active.current||reduced){frame=0;return;}
     frame=requestAnimationFrame(loop);
     if(now-last<1000/fps)return;
     const dt=last?Math.min((now-last)/1000,.06):0;last=now;
     time+=dt;
     phase.current.t=Math.min(1,phase.current.t+dt/.78);
     const desired=inspect.current?1:0;
     reveal.current+=(desired-reveal.current)*Math.min(1,dt*6.2);
     if(Math.abs(reveal.current-desired)<.001)reveal.current=desired;
     draw();
   }
   function start(){
     if(document.hidden||!visible||!valid)return;
     last=0;draw();
     if(!reduced&&active.current&&!frame)frame=requestAnimationFrame(loop);
   }
   function stop(){cancelAnimationFrame(frame);frame=0;}
   resume.current=start;halt.current=stop;
   if(typeof IntersectionObserver !== "undefined"){
     observer=new IntersectionObserver(([entry])=>{visible=Boolean(entry?.isIntersecting);if(visible)start();else{cancelAnimationFrame(frame);frame=0;}},{rootMargin:"100px 0px"});
     observer.observe(el);
   } else {
     visible=true;
   }
   if(typeof ResizeObserver !== "undefined"){
     resizeObserver=new ResizeObserver(resize);resizeObserver.observe(el);
   } else {
     window.addEventListener("resize",resize);
   }
   const visibility=()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else start();};
   const lose=(ev:Event)=>{ev.preventDefault();valid=false;cancelAnimationFrame(frame);frame=0;el.dataset["webgl"]="fallback";};
   document.addEventListener("visibilitychange",visibility);
   el.addEventListener("webglcontextlost",lose);
   el.dataset["webgl"]="ready";
   resize();
   return ()=>{
     cancelAnimationFrame(frame);observer?.disconnect();resizeObserver?.disconnect();
     window.removeEventListener("resize",resize);
     document.removeEventListener("visibilitychange",visibility);
     el.removeEventListener("webglcontextlost",lose);
     paint.current=null;resume.current=null;halt.current=null;
     meshes.forEach(m=>{if(m.buffer)ctx.deleteBuffer(m.buffer);});
     if(streamBuffer)ctx.deleteBuffer(streamBuffer);
     for(const obj of [readyMesh,readyParticle]){ctx.deleteProgram(obj.prog);obj.shaders.forEach(s=>ctx.deleteShader(s));}
   };
 },[]);
 return <canvas ref={canvas} className="vn-core-webgl vn-core-premium"
   aria-hidden="true" onPointerMove={e=>{
     if(e.pointerType!=="mouse")return;
     const r=e.currentTarget.getBoundingClientRect();
     pointer.current=[((e.clientX-r.left)/r.width-.5)*2,((e.clientY-r.top)/r.height-.5)*2,0];
     if(!active.current)paint.current?.();
   }} onPointerLeave={()=>{pointer.current=[0,0,0];if(!active.current)paint.current?.();}}/>;
}
