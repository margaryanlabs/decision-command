import type { EarthImagery, EarthImagePixels } from "./veto-earth-imagery";
import { earthSolarVector } from "./veto-earth-imagery";

/** A CPU-textured orthographic sphere. Keeps the current source-aware
 * marker projection and touch interaction while replacing the synthetic
 * land colors with historic NASA Blue Marble / night-lights mosaics.
 *
 * The terminator follows UTC approximately; the satellite composites
 * represent historical imagery, NOT live cameras or live city brightness.
 */
type Orientation = {lon:number;lat:number};
const RAD = Math.PI/180;
const TAU = Math.PI*2;
const clamp = (n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const sample=(map:EarthImagePixels, u:number,v:number)=>{
  const x=Math.min(map.width-1, Math.floor(u*map.width));
  const y=Math.min(map.height-1, Math.floor(v*map.height));
  return (y*map.width+x)*4;
};
const smooth=(lo:number,hi:number,x:number)=>{
  const t=clamp((x-lo)/(hi-lo),0,1);
  return t*t*(3-2*t);
};

export function renderTexturedEarth(
  ctx:CanvasRenderingContext2D,
  centerX:number,centerY:number,radius:number,
  orientation:Orientation,
  imagery:EarthImagery,
  now:Date,
): boolean {
  const texture=imagery.blueMarble;
  if(!texture)return false;
  const night=imagery.cityLights;
  const diameter=Math.max(1,Math.round(radius*2));
  const buffer=document.createElement("canvas");
  buffer.width=diameter;buffer.height=diameter;
  const bctx=buffer.getContext("2d");
  if(!bctx)return false;
  const image=bctx.createImageData(diameter,diameter);
  const out=image.data;
  const rad=diameter/2,tilt=orientation.lat*RAD;
  const lon0=orientation.lon*RAD;
  const sinTilt=Math.sin(tilt),cosTilt=Math.cos(tilt);
  const sun=earthSolarVector(now);
  const solarLon=sun.longitude*RAD,solarLat=sun.latitude*RAD;
  const sinSolar=Math.sin(solarLat),cosSolar=Math.cos(solarLat);
  const day=texture.pixels,lights=night?.pixels;
  for(let py=0;py<diameter;py++){
    const vertical=(rad-py)/rad;
    for(let px=0;px<diameter;px++){
      const horizontal=(px-rad)/rad;
      const rr=horizontal*horizontal+vertical*vertical;
      if(rr>=1)continue;
      const z=Math.sqrt(1-rr);
      const latitude=Math.asin(clamp(vertical*cosTilt+z*sinTilt,-1,1));
      const longitude=lon0+Math.atan2(horizontal,z*cosTilt-vertical*sinTilt);
      const u=((longitude/TAU+.5)%1+1)%1;
      const v=clamp(.5-latitude/Math.PI,0,.99999);
      const surface=sample(texture,u,v);
      const illumination=Math.sin(latitude)*sinSolar+
        Math.cos(latitude)*cosSolar*Math.cos(longitude-solarLon);
      const sunlight=smooth(-.13,.20,illumination);
      const diffuse=.32+.84*Math.max(0,illumination);
      const fade=1-sunlight;
      const rim=Math.pow(1-z,2.15);
      const k=(py*diameter+px)*4;
      const n=night?sample(night,u,v):0;
      for(let channel=0;channel<3;channel++){
        const base=day[surface+channel]??0;
        const city=lights?(lights[n+channel]??0):0;
        const oceanNight=channel===0?5:channel===1?13:29;
        const darkColor=base*.045+oceanNight+city*.76;
        const glare=channel===0?17:channel===1?76:114;
        const color=base*diffuse*sunlight+darkColor*fade+rim*glare;
        out[k+channel]=Math.round(clamp(color,0,255));
      }
      out[k+3]=255;
    }
  }
  bctx.putImageData(image,0,0);

  ctx.save();
  // Volumetric-looking atmosphere; not a fake marker layer.
  const atmospheric=ctx.createRadialGradient(centerX,centerY,radius*.75,centerX,centerY,radius*1.17);
  atmospheric.addColorStop(0,"rgba(31,107,154,0)");
  atmospheric.addColorStop(.66,"rgba(47,117,160,.07)");
  atmospheric.addColorStop(.86,"rgba(56,153,205,.22)");
  atmospheric.addColorStop(1,"rgba(56,153,205,0)");
  ctx.fillStyle=atmospheric;
  ctx.beginPath();ctx.arc(centerX,centerY,radius*1.17,0,TAU);ctx.fill();
  ctx.shadowColor="rgba(69,169,234,.46)";
  ctx.shadowBlur=25;
  ctx.beginPath();ctx.arc(centerX,centerY,radius,0,TAU);
  ctx.fillStyle="#061624";ctx.fill();
  ctx.shadowBlur=0;
  ctx.drawImage(buffer,centerX-radius,centerY-radius,radius*2,radius*2);
  ctx.strokeStyle="rgba(152,217,249,.38)";
  ctx.lineWidth=1.2;
  ctx.beginPath();ctx.arc(centerX,centerY,radius-.7,0,TAU);ctx.stroke();
  ctx.restore();
  return true;
}
