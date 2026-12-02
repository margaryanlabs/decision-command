import type { EarthImagery, EarthImagePixels } from "./veto-earth-imagery";
import { earthSolarVector } from "./veto-earth-imagery";

/**
 * True orthographic Earth, anti-aliased in a square offscreen surface.
 *
 * Historic NASA Blue Marble and night-lights mosaics; never live imagery.
 * Adaptive sampling ensures that a static Retina globe gets a genuinely
 * sharp limb, while motion has a bounded CPU cost on modest phones.
 */
type Orientation = {lon:number;lat:number};
const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (n:number,min:number,max:number) => Math.max(min,Math.min(max,n));
const smooth = (lo:number,hi:number,x:number) => {
  const t=clamp((x-lo)/(hi-lo),0,1);
  return t*t*(3-2*t);
};

/** Bilinear geographic texture sampling, including seamless longitude wrap.
 * Nearest-neighbour sampling was visibly blocky at globe-scale resolution.
 */
function sampleBilinear(map: EarthImagePixels, u:number, v:number, channel:number): number {
  const x=u*map.width-.5, y=v*map.height-.5;
  const floorX=Math.floor(x), floorY=Math.floor(y);
  const a=x-floorX, b=y-floorY;
  const x0=((floorX%map.width)+map.width)%map.width;
  const x1=(x0+1)%map.width;
  const y0=clamp(floorY,0,map.height-1),y1=clamp(floorY+1,0,map.height-1);
  const d=map.pixels;
  const c00=d[(y0*map.width+x0)*4+channel]??0;
  const c10=d[(y0*map.width+x1)*4+channel]??0;
  const c01=d[(y1*map.width+x0)*4+channel]??0;
  const c11=d[(y1*map.width+x1)*4+channel]??0;
  return (c00*(1-a)+c10*a)*(1-b)+(c01*(1-a)+c11*a)*b;
}

/** A fixed, square buffer is always drawn as a circle.
 * @param quality Render samples per CSS pixel; 1.65 at rest and ~1.0 during
 * motion. Bound to 1250 to protect mobile memory and prevent jank.
 */
export function renderTexturedEarth(
  ctx:CanvasRenderingContext2D,
  centerX:number,centerY:number,radius:number,
  orientation:Orientation,
  imagery:EarthImagery,
  now:Date,
  quality=1.65,
  obsidian=false,
): boolean {
  const texture=imagery.blueMarble;
  if(!texture)return false;
  const night=imagery.cityLights;
  const diameter=Math.max(2,Math.round(Math.min(radius*2*clamp(quality,1,2),1250)));
  const buffer=document.createElement("canvas");
  buffer.width=diameter;buffer.height=diameter;
  const bctx=buffer.getContext("2d");
  if(!bctx)return false;
  const image=bctx.createImageData(diameter,diameter);
  const out=image.data;
  const rad=diameter/2;
  const tilt=orientation.lat*RAD,lon0=orientation.lon*RAD;
  const sinTilt=Math.sin(tilt),cosTilt=Math.cos(tilt);
  const sun=earthSolarVector(now);
  const solarLon=sun.longitude*RAD,solarLat=sun.latitude*RAD;
  const sinSolar=Math.sin(solarLat),cosSolar=Math.cos(solarLat);
  for(let py=0;py<diameter;py++){
    const vertical=(rad-(py+.5))/rad;
    for(let px=0;px<diameter;px++){
      const horizontal=((px+.5)-rad)/rad;
      const rr=horizontal*horizontal+vertical*vertical;
      if(rr>=1)continue;
      const z=Math.sqrt(1-rr);
      const latitude=Math.asin(clamp(vertical*cosTilt+z*sinTilt,-1,1));
      const longitude=lon0+Math.atan2(horizontal,z*cosTilt-vertical*sinTilt);
      const u=((longitude/TAU+.5)%1+1)%1;
      const v=clamp(.5-latitude/Math.PI,0,.99999);
      const illumination=Math.sin(latitude)*sinSolar+
        Math.cos(latitude)*cosSolar*Math.cos(longitude-solarLon);
      const sunlight=smooth(-.13,.20,illumination);
      const diffuse=.42+.70*Math.max(0,illumination);
      const fade=1-sunlight;
      const rim=Math.pow(1-z,2.15);
      const k=(py*diameter+px)*4;
      const landScore=obsidian?clamp((sampleBilinear(texture,u,v,1)-sampleBilinear(texture,u,v,2)+25)/100,0,1):0;
      const edgeCoverage=smooth(0,1.8/rad,1-Math.sqrt(rr));
      for(let channel=0;channel<3;channel++){
        const base=sampleBilinear(texture,u,v,channel);
        const city=night?sampleBilinear(night,u,v,channel):0;
        const oceanNight=channel===0?4:channel===1?10:20;
        const darkColor=base*.035+oceanNight+city*.79;
        const glare=channel===0?18:channel===1?59:103;
        let color=base*diffuse*sunlight+darkColor*fade+rim*glare;
        if(obsidian){
          const sea=[26,29,34],land=[111,121,130],nightTint=[148,142,147],rimTint=[26,25,32];
          color=(sea[channel]!*(1-landScore)+land[channel]!*landScore)*(.53+.43*sunlight)*(.83+.17*Math.max(0,illumination))
            +(city*nightTint[channel]!/255)*fade*.56+rim*rimTint[channel]!;
        }
        out[k+channel]=Math.round(clamp(color,0,255));
      }
      out[k+3]=Math.round(255*edgeCoverage);
    }
  }
  bctx.putImageData(image,0,0);

  ctx.save();
  const atmospheric=ctx.createRadialGradient(centerX,centerY,radius*.75,centerX,centerY,radius*1.15);
  atmospheric.addColorStop(0,obsidian?"rgba(70,14,37,0)":"rgba(29,91,140,0)");
  atmospheric.addColorStop(.66,obsidian?"rgba(99,26,57,.06)":"rgba(50,121,170,.07)");
  atmospheric.addColorStop(.87,obsidian?"rgba(144,48,82,.16)":"rgba(57,139,193,.20)");
  atmospheric.addColorStop(1,obsidian?"rgba(144,48,82,0)":"rgba(57,139,193,0)");
  ctx.fillStyle=atmospheric;
  ctx.beginPath();ctx.arc(centerX,centerY,radius*1.15,0,TAU);ctx.fill();
  ctx.shadowColor=obsidian?"rgba(155,56,91,.32)":"rgba(68,151,206,.45)";
  ctx.shadowBlur=24;
  ctx.beginPath();ctx.arc(centerX,centerY,radius,0,TAU);
  ctx.fillStyle=obsidian?"#0b1015":"#061624";ctx.fill();
  ctx.shadowBlur=0;
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality="high";
  // Source and destination dimensions always have identical aspect ratios.
  ctx.drawImage(buffer,centerX-radius,centerY-radius,radius*2,radius*2);
  ctx.strokeStyle=obsidian?"rgba(183,112,136,.25)":"rgba(156,216,249,.33)";
  ctx.lineWidth=1;
  ctx.beginPath();ctx.arc(centerX,centerY,radius-.7,0,TAU);ctx.stroke();
  ctx.restore();
  return true;
}
