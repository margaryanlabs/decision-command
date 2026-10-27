/**
 * One orthographic layout for WebGL, Canvas fallback and event hit testing.
 * The mobile inset protects both sides, including when users zoom in.
 */
export type EyeSize = { width:number; height:number };
export type EyeGeometry = { cx:number;cy:number;radius:number };
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));

export function eyeGeometry(size:EyeSize, zoom:number):EyeGeometry {
  const {width:w,height:h}=size;
  const compact=w<610;
  // Mobile: use the true geometric center. Previous desktop offset and
  // zoom multiplication could crop the right limb of Earth.
  const cx=compact?w*.49:w*.56;
  const cy=compact?h*.52:h*.515;
  const pad=compact?Math.max(15,w*.046):Math.max(20,w*.026);
  const maxRadius=Math.max(35,Math.min(cx-pad,w-cx-pad,cy-pad,h-cy-pad));
  const base=Math.min(
    compact?w*.425:w*.415,
    compact?h*.438:h*.445,
    compact?240:367,
  );
  return {cx,cy,radius:clamp(base*zoom,24,maxRadius)};
}

/**
 * Independent of outer viewport width: the embed can be 300px while a fold
 * or desktop browser is 900px wide. All layers must share this CSS height.
 */
export function compactEyeSurface(measuredWidth:number):EyeSize {
  const width=Math.max(1,Math.round(Number.isFinite(measuredWidth)?measuredWidth:320));
  const height=Math.round(Math.min(520,Math.max(265,width<520?width*1.09:width*.82)));
  return {width,height};
}

/** Pinch zoom is a UI camera gesture, never a source-data transform. */
export function pinchEyeZoom(startZoom:number,startDistance:number,currentDistance:number):number {
  if (![startZoom,startDistance,currentDistance].every(Number.isFinite) ||
      startDistance <= 0 || currentDistance <= 0) return clamp(startZoom,.76,1.23);
  return clamp(startZoom*currentDistance/startDistance,.76,1.23);
}
