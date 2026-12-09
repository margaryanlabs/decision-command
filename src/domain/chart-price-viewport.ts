/** Presentation-only price viewport. Manual bounds do not depend on live candles. */
export type PriceViewport={low:number;high:number};
export function validPriceViewport(value:PriceViewport|null):value is PriceViewport{
 return value!==null&&Number.isFinite(value.low)&&Number.isFinite(value.high)&&value.high>value.low&&Number.isFinite(value.high-value.low);
}
export function panPriceViewport(origin:PriceViewport,deltaCssPixels:number,plotCssHeight:number):PriceViewport{
 if(!validPriceViewport(origin)||!Number.isFinite(deltaCssPixels)||!Number.isFinite(plotCssHeight)||plotCssHeight<=0)return origin;
 const delta=deltaCssPixels/plotCssHeight*(origin.high-origin.low);
 const next={low:origin.low+delta,high:origin.high+delta};
 return validPriceViewport(next)?next:origin;
}
export function zoomPriceViewport(origin:PriceViewport,factor:number,anchorFraction=.5):PriceViewport{
 if(!validPriceViewport(origin)||!Number.isFinite(factor)||factor<=0||!Number.isFinite(anchorFraction))return origin;
 // Avoid round-trip floating point drift on an unchanged price gesture.
 if(factor===1)return origin;
 const fraction=Math.max(0,Math.min(1,anchorFraction));
 const span=(origin.high-origin.low)*Math.max(.05,Math.min(20,factor));
 const anchor=origin.high-(origin.high-origin.low)*fraction;
 const next={low:anchor-span*(1-fraction),high:anchor+span*fraction};
 return validPriceViewport(next)?next:origin;
}
type PlotCandle={low:number;high:number;open:number;close:number;volume:number};
/** Validate once per immutable visible closed slice, not per quote or resize. */
export function validPlotCandle(row:PlotCandle):boolean{
 return Number.isFinite(row.low)&&Number.isFinite(row.high)&&Number.isFinite(row.open)&&Number.isFinite(row.close)&&Number.isFinite(row.volume)&&row.low>0&&row.high>=row.low&&row.open>=row.low&&row.open<=row.high&&row.close>=row.low&&row.close<=row.high&&row.volume>=0;
}
export function closedPlotExtents(rows:readonly PlotCandle[]):{lo:number;hi:number;maxVolume:number}|null{
 if(rows.length<2)return null;
 let lo=Infinity,hi=-Infinity,maxVolume=0;
 for(const row of rows){
  if(!validPlotCandle(row))return null;
  if(row.low<lo)lo=row.low;
  if(row.high>hi)hi=row.high;
  if(row.volume>maxVolume)maxVolume=row.volume;
 }
 return {lo,hi,maxVolume};
}

/** Fit positive observed prices without overflowing intermediate sums. */
export function automaticPriceViewport(lo:number,hi:number,zoom:number):PriceViewport|null{
 if(![lo,hi,zoom].every(Number.isFinite)||lo<=0||hi<lo||zoom<=0)return null;
 const span=Math.max((hi-lo)*1.2,hi*.003)*zoom;
 const center=lo+(hi-lo)/2;
 const next={low:center-span/2,high:center+span/2};
 return validPriceViewport(next)?next:null;
}

/** Closed candles own the plot. A malformed optional live overlay must
 * never blank the verified history. If live expansion cannot be represented,
 * withhold both live overlays for that frame and retain the closed fit. */
export function resolveLivePlotFrame<T extends {row:PlotCandle}>(closed:{lo:number;hi:number;maxVolume:number},
  forming:T|null,mid:number|null,zoom:number,manual:PriceViewport|null){
 const closedAuto=automaticPriceViewport(closed.lo,closed.hi,zoom);
 const acceptedManual=validPriceViewport(manual)?manual:null;
 if(!closedAuto&&!acceptedManual)return null;
 const bar=forming&&validPlotCandle(forming.row)?forming:null;
 const quote=mid!==null&&Number.isFinite(mid)&&mid>0?mid:null;
 const lo=Math.min(closed.lo,bar?.row.low??closed.lo,quote??closed.lo);
 const hi=Math.max(closed.hi,bar?.row.high??closed.hi,quote??closed.hi);
 const liveAuto=automaticPriceViewport(lo,hi,zoom);
 if(!liveAuto)return {range:acceptedManual??closedAuto!,forming:null,mid:null,maxVolume:closed.maxVolume,liveWithheld:forming!==null||mid!==null};
 return {range:acceptedManual??liveAuto,forming:bar,mid:quote,maxVolume:Math.max(closed.maxVolume,bar?.row.volume??0),
  liveWithheld:(forming!==null&&!bar)||(mid!==null&&quote===null)};
}

export function resolvePriceViewport(auto:PriceViewport,manual:PriceViewport|null):PriceViewport{
 return validPriceViewport(manual)?manual:auto;
}


/** Lock the intended axes when the second finger arrives. Near-horizontal
 * or near-vertical pinches do not unintentionally rescale the other axis.
 * Diagonal pinches may operate on both axes independently. CSS pixels. */
export function priceChartPinchAxes(dx:number,dy:number):{x:boolean;y:boolean}{
 if(!Number.isFinite(dx)||!Number.isFinite(dy))return {x:false,y:false};
 const x=Math.abs(dx),y=Math.abs(dy),max=Math.max(x,y);
 return {x:x>=12&&x>=max*.4,y:y>=12&&y>=max*.4};
}

/** Anchor the price under the initial midpoint at the current midpoint.
 * The original bounds are immutable throughout a gesture. Invalid/no-op
 * samples cannot detach AutoScale or silently create invalid price bounds. */
export function pinchPriceViewport(origin:PriceViewport,initialDistance:number,currentDistance:number,initialFraction:number,currentFraction:number):PriceViewport|null{
 if(!validPriceViewport(origin)||![initialDistance,currentDistance,initialFraction,currentFraction].every(Number.isFinite)||initialDistance<12||currentDistance<12||initialFraction<0||initialFraction>1||currentFraction<0||currentFraction>1)return null;
 if(initialDistance===currentDistance&&initialFraction===currentFraction)return origin;
 const oldSpan=origin.high-origin.low;
 const span=oldSpan*Math.max(.05,Math.min(20,initialDistance/currentDistance));
 const anchor=origin.high-oldSpan*initialFraction;
 const next={low:anchor-span*(1-currentFraction),high:anchor+span*currentFraction};
 return validPriceViewport(next)?next:null;
}

/** A horizontal thumb swipe must not implicitly detach automatic pricing.
 * Keep deliberate vertical pan and already-manual two-axis pan available. */
export function shouldPanPrice(dx:number,dy:number,manual:boolean):boolean {
 if(!Number.isFinite(dx)||!Number.isFinite(dy))return false;
 return Math.abs(dy)>=3&&(manual||(Math.abs(dy)>=10&&Math.abs(dy)>=Math.abs(dx)*1.5));
}

/** Count observed candle ranges intersecting the current price scale. */
export function visibleClosedCandles(rows:readonly PriceViewport[],range:PriceViewport):number{
 if(!validPriceViewport(range))return 0;
 return rows.reduce((n,row)=>n+Number(Number.isFinite(row.low)&&Number.isFinite(row.high)&&row.high>=row.low&&row.high>=range.low&&row.low<=range.high),0);
}

/** Available chart height in an explicitly bounded scroll container.
 * Convert the plot's screen offset to content coordinates; scrolling must
 * never increase the allocated plot size. All inputs are CSS pixels. */
export function availableChartHeight(containerHeight:number,containerTop:number,plotTop:number,scrollTop:number,dockHeight:number,footerHeight:number,paddingBottom:number):number|null{
 if(![containerHeight,containerTop,plotTop,scrollTop,dockHeight,footerHeight,paddingBottom].every(Number.isFinite)||containerHeight<=0||scrollTop<0||dockHeight<0||footerHeight<0||paddingBottom<0)return null;
 const offset=plotTop-containerTop+scrollTop;
 if(!Number.isFinite(offset))return null;
 // A partially clipped or transiently translated plot must not allocate
 // more than the container's entire content height.
 const height=containerHeight-Math.max(0,offset)-dockHeight-footerHeight-paddingBottom-8;
 return Number.isFinite(height)?Math.max(0,Math.floor(height)):null;
}

/** Decide by bounds, not object identity. A manual gesture may deliberately
 * return to its original bounds; an automatic gesture must first change them. */
export function priceGestureTarget(origin:PriceViewport,next:PriceViewport|null,manual:boolean):PriceViewport|null{
 if(!validPriceViewport(origin)||!validPriceViewport(next))return null;
 return manual||origin.low!==next.low||origin.high!==next.high?next:null;
}

/** A horizontal move along the price axis is not a request to rescale it. */
export function priceAxisDragViewport(origin:PriceViewport,dy:number,manual:boolean):PriceViewport|null{
 if(!Number.isFinite(dy)||(!manual&&Math.abs(dy)<3))return null;
 return priceGestureTarget(origin,zoomPriceViewport(origin,Math.exp(Math.max(-3,Math.min(3,dy/160)))),manual);
}

/** Preserve the last usable chart layout during likely IME occlusion.
 * The caller retains the previous accepted measurement across subscriptions.
 * This is a heuristic, not physical keyboard detection. Real width changes
 * are accepted unless the new viewport is still visibly occluded. */
export type ChartViewportSize={width:number;height:number};
export function stableChartViewport(previous:ChartViewportSize|null,width:number,layoutHeight:number,visualHeight:number,editing:boolean):ChartViewportSize|null{
 if(![width,layoutHeight,visualHeight].every(Number.isFinite)||width<=0||layoutHeight<=0||visualHeight<=0)return null;
 if(editing&&(layoutHeight-visualHeight>100||(previous?.width===width&&previous.height-visualHeight>100)))return null;
 if(previous?.width===width&&previous.height===visualHeight)return previous;
 return {width,height:visualHeight};
}

/** Focus and expanded panes use the measured available height, independent
 * of plot width. A short viewport deliberately permits scrolling rather
 * than shrinking the candle area below the usable minimum. */
export function expandedChartHeight(viewportHeight:number,available:number|null):number{
 const viewport=Number.isFinite(viewportHeight)&&viewportHeight>0?viewportHeight:800;
 const measured=available!==null&&Number.isFinite(available)?available:viewport-160;
 return Math.max(180,Math.floor(Math.min(viewport,measured)));
}

/** Shared SVG vertical layout in viewBox units. Compact workspaces reserve
 * less space for the volume strip; both renderers and the live bar must use
 * the same bounds, so resizing cannot move volume marks into the price plot. */
export function chartVerticalGeometry(height:number,recovery:boolean){
 if(!Number.isFinite(height)||height<=0)return null;
 const top=recovery?18:30;
 const volumeBottom=height-30;
 const volumeHeight=recovery?Math.max(24,Math.min(48,Math.round(height*.10))):40;
 const volumeTop=volumeBottom-volumeHeight;
 const volumeRule=recovery?volumeTop-16:height-91;
 const volumeLabel=recovery?volumeTop-4:height-77;
 const bottom=recovery?volumeRule-6:height-112;
 if(bottom<=top)return null;
 return {top,bottom,volumeTop,volumeBottom,volumeHeight,volumeRule,volumeLabel};
}

/** A price gesture must start within the price plot or its dedicated axis.
 * Volume, the time axis, and other non-price strips may pan time only.
 * For a two-finger gesture the caller passes the initial midpoint. */
export function chartPriceGestureOrigin(point:{x:number;y:number}|null,bounds:{left:number;right:number;top:number;bottom:number},axis:boolean):boolean{
 if(!point||![point.x,point.y,bounds.left,bounds.right,bounds.top,bounds.bottom].every(Number.isFinite)||bounds.right<=bounds.left||bounds.bottom<=bounds.top)return false;
 return point.y>=bounds.top&&point.y<=bounds.bottom&&(axis?point.x>=bounds.right:point.x>=bounds.left&&point.x<bounds.right);
}
