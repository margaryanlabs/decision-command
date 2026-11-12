import type { EarthImagery, EarthImagePixels } from "./veto-earth-imagery";
import { earthSolarVector } from "./veto-earth-imagery";
import type { EyeGeometry, EyeSize } from "./veto-earth-layout";

/** GPU-only visual Earth and deep-space atmosphere; real event pins are rendered
 * independently by the evidence overlay, not synthesized here.
 * Uses no extra dependencies, no accounts, no API keys and no trade authority.
 */
export type EyeCamera={lon:number;lat:number;zoom:number};
export type EyeGlobeRenderer={
  draw:(size:EyeSize,camera:EyeCamera,geo:EyeGeometry,now:Date)=>void;
  destroy:()=>void;
};
const vertex="#version 300 es\nprecision highp float;\nvoid main(){\n  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);\n  gl_Position=vec4(p*2.0-1.0,0.0,1.0);\n}";
const fragment="#version 300 es\nprecision highp float;\nuniform sampler2D u_day,u_night;\nuniform vec2 u_size,u_center,u_solar;\nuniform float u_dpr,u_radius,u_lon,u_lat,u_hasDay,u_hasNight,u_obsidian;\nout vec4 frag;\nconst float PI=3.14159265359,TAU=6.28318530718;\nfloat hash21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}\nfloat smooth01(float a,float b,float x){float t=clamp((x-a)/(b-a),0.0,1.0);return t*t*(3.0-2.0*t);}\nvoid main(){\n  vec2 px=vec2(gl_FragCoord.x/u_dpr,u_size.y-gl_FragCoord.y/u_dpr);\n  vec2 uv=px/u_size;\n  vec2 offset=(px-u_center)/u_radius;\n  float r=length(offset);\n  vec3 space=mix(vec3(.025,.042,.071),vec3(.018,.052,.076),uv.x);\n  space+=vec3(.024,.061,.088)*exp(-dot(uv-vec2(.72,.33),uv-vec2(.72,.33))*3.7);\n  space+=vec3(.018,.048,.072)*exp(-r*r*1.3);\n  vec2 stars=uv*vec2(157.0,109.0)+vec2(u_lon*.013,u_lat*.009);\n  vec2 cell=floor(stars),local=fract(stars)-.5;\n  float seed=hash21(cell);\n  float star=step(.9935,seed)*exp(-dot(local,local)*165.0);\n  star+=step(.999,seed)*exp(-dot(local,local)*20.0)*.24;\n  space+=vec3(.34,.54,.68)*star;\n  float e1=length(vec2(offset.x/1.38,offset.y/.47));\n  float e2=length(vec2(offset.x/1.30,offset.y/.61));\n  float ring=exp(-pow((e1-1.0)*136.0,2.0))*.095+exp(-pow((e2-1.0)*118.0,2.0))*.055;\n  space+=vec3(.21,.37,.48)*ring;\n  if(u_obsidian>.5){\n    space=vec3(.003,.002,.006)+vec3(.018,.006,.013)*exp(-r*r*1.5)+vec3(.29,.18,.23)*star+vec3(.16,.05,.087)*ring;\n  }\n  if(r>=1.0){\n    float atmosphere=exp(-pow((r-1.02)*16.0,2.0))*.33*(1.0-smooth01(1.01,1.24,r));\n    frag=vec4(space+(u_obsidian>.5?vec3(.24,.048,.096):vec3(.057,.23,.38))*atmosphere,1.0);return;\n  }\n  float z=sqrt(max(0.0,1.0-r*r));\n  float y=-offset.y,tilt=radians(u_lat),lon=radians(u_lon);\n  float latitude=asin(clamp(y*cos(tilt)+z*sin(tilt),-1.0,1.0));\n  float longitude=lon+atan(offset.x,z*cos(tilt)-y*sin(tilt));\n  vec2 geo=vec2(fract(longitude/TAU+.5),clamp(.5-latitude/PI,.0001,.9999));\n  vec3 day=texture(u_day,geo).rgb,night=texture(u_night,geo).rgb;\n  if(u_hasDay<.5){\n    float land=step(.48,day.r);\n    day=mix(vec3(.029,.18,.28),vec3(.18,.38,.28),land);\n  }\n  float sunLat=radians(u_solar.y),sunLon=radians(u_solar.x);\n  float light=sin(latitude)*sin(sunLat)+cos(latitude)*cos(sunLat)*cos(longitude-sunLon);\n  float sunlight=smooth01(-.16,.16,light);\n  float diffuse=.43+.73*max(0.0,light);\n  vec3 nighttime=day*.05+vec3(.012,.034,.070)+night*.88*u_hasNight;\n  vec3 color=mix(nighttime,day*diffuse,sunlight);\n  float rim=pow(1.0-z,2.7);\n  color+=rim*vec3(.064,.22,.33);\n  if(u_obsidian>.5){\n    float land=smooth01(-.035,.095,day.g-day.b);\n    vec3 obs=mix(vec3(.019,.022,.031),vec3(.20,.185,.207),land);\n    float city=clamp(dot(night,vec3(.30,.59,.11)),0.0,1.0)*u_hasNight;\n    vec3 nightObs=obs*.20+vec3(.72,.47,.56)*city*.77;\n    color=mix(nightObs,obs*(.54+.68*max(0.0,light)),sunlight);\n    color+=rim*vec3(.23,.055,.103);\n  }\n  frag=vec4(color,1.0);\n}";
function compile(gl:WebGL2RenderingContext,kind:number,code:string){
  const shader=gl.createShader(kind);
  if(!shader)return null;
  gl.shaderSource(shader,code);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
    gl.deleteShader(shader);return null;
  }
  return shader;
}
function createTexture(gl:WebGL2RenderingContext,pixels:EarthImagePixels|null){
  const t=gl.createTexture();if(!t)return null;
  gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  if(pixels){
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,pixels.width,pixels.height,0,
      gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(pixels.pixels));
  }else{
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,
      gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
  }
  return t;
}
export function createEyeWebGlobe(
  canvas:HTMLCanvasElement,imagery:EarthImagery,fallback:EarthImagePixels,obsidian=false,
):EyeGlobeRenderer|null{
  let gl:WebGL2RenderingContext|null=null;
  try{gl=canvas.getContext("webgl2",{alpha:false,antialias:true,powerPreference:"high-performance"});}catch{return null;}
  if(!gl)return null;
  const v=compile(gl,gl.VERTEX_SHADER,vertex),f=compile(gl,gl.FRAGMENT_SHADER,fragment);
  if(!v||!f){if(v)gl.deleteShader(v);if(f)gl.deleteShader(f);return null;}
  const program=gl.createProgram();
  if(!program){gl.deleteShader(v);gl.deleteShader(f);return null;}
  gl.attachShader(program,v);gl.attachShader(program,f);
  gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return null;}
  const vao=gl.createVertexArray();
  const day=createTexture(gl,imagery.blueMarble??fallback);
  const night=createTexture(gl,imagery.cityLights);
  if(!day||!night||!vao){
    if(day)gl.deleteTexture(day);if(night)gl.deleteTexture(night);
    if(vao)gl.deleteVertexArray(vao);
    gl.deleteProgram(program);return null;
  }
  gl.useProgram(program);
  const u=(name:string)=>gl!.getUniformLocation(program,name);
  const slots={
    size:u("u_size"),dpr:u("u_dpr"),center:u("u_center"),
    radius:u("u_radius"),lon:u("u_lon"),lat:u("u_lat"),
    solar:u("u_solar"),hasDay:u("u_hasDay"),hasNight:u("u_hasNight"),
    day:u("u_day"),night:u("u_night"),obsidian:u("u_obsidian"),
  };
  gl.uniform1i(slots.day,0);gl.uniform1i(slots.night,1);
  let disposed=false;
  return {
    draw(size,camera,geo,now){
      if(disposed)return;
      const dpr=Math.min(window.devicePixelRatio||1,2);
      const width=Math.round(size.width*dpr),height=Math.round(size.height*dpr);
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      gl!.viewport(0,0,width,height);
      gl!.useProgram(program);gl!.bindVertexArray(vao);
      gl!.activeTexture(gl!.TEXTURE0);gl!.bindTexture(gl!.TEXTURE_2D,day);
      gl!.activeTexture(gl!.TEXTURE1);gl!.bindTexture(gl!.TEXTURE_2D,night);
      gl!.uniform2f(slots.size,size.width,size.height);
      gl!.uniform1f(slots.dpr,dpr);
      gl!.uniform2f(slots.center,geo.cx,geo.cy);
      gl!.uniform1f(slots.radius,geo.radius);
      gl!.uniform1f(slots.lon,camera.lon);gl!.uniform1f(slots.lat,camera.lat);
      const solar=earthSolarVector(now);
      gl!.uniform2f(slots.solar,solar.longitude,solar.latitude);
      gl!.uniform1f(slots.hasDay,imagery.blueMarble?1:0);
      gl!.uniform1f(slots.hasNight,imagery.cityLights?1:0);\n      gl!.uniform1f(slots.obsidian,obsidian?1:0);
      gl!.drawArrays(gl!.TRIANGLES,0,3);
    },
    destroy(){
      if(disposed)return;
      disposed=true;gl!.deleteTexture(day);gl!.deleteTexture(night);
      gl!.deleteVertexArray(vao);gl!.deleteProgram(program);
    },
  };
}
