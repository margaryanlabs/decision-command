/** Presentation-only helpers for the embedded original renderer. */
export function shouldPanPrice(dx:number,dy:number,manual:boolean):boolean {
 if(!Number.isFinite(dx)||!Number.isFinite(dy))return false;
 return Math.abs(dy)>=3&&(manual||(Math.abs(dy)>=10&&Math.abs(dy)>=Math.abs(dx)*1.5));
}
export function visibleClosedCandles(rows:readonly {low:number;high:number}[],low:number,high:number):number {
 if(!Number.isFinite(low)||!Number.isFinite(high)||high<=low)return 0;
 return rows.reduce((n,row)=>n+Number(Number.isFinite(row.low)&&Number.isFinite(row.high)&&row.high>=row.low&&row.high>=low&&row.low<=high),0);
}
export function embeddedPlotAvailable(mainHeight:number,mainTop:number,plotTop:number,scrollTop:number,dockHeight:number,footerHeight:number,paddingBottom:number):number {
 if(![mainHeight,mainTop,plotTop,scrollTop,dockHeight,footerHeight,paddingBottom].every(Number.isFinite)||mainHeight<=0||scrollTop<0||dockHeight<0||footerHeight<0||paddingBottom<0)return 0;
 const offset=plotTop-mainTop+scrollTop;
 if(!Number.isFinite(offset))return 0;
 const remaining=mainHeight-Math.max(0,offset)-dockHeight-footerHeight-paddingBottom-8;
 return Number.isFinite(remaining)?Math.max(0,Math.floor(remaining)):0;
}

// Lock automatic-price intent once per pointer stream, not on every sample.
// Existing manual scale remains freely pannable; axis drag and pinch are separate.
export function pricePanIntent(previous:boolean|null,dx:number,dy:number,manual:boolean):boolean|null {
 if(previous!==null)return previous;
 if(!Number.isFinite(dx)||!Number.isFinite(dy))return null;
 if(manual)return true;
 if(Math.max(Math.abs(dx),Math.abs(dy))<10)return null;
 return shouldPanPrice(dx,dy,false);
}

// Highlight only observed on-screen geometry, not the object's reference price.
// Global visual priority is the canonical plot admission. Same-kind duplicates
// are hidden upstream; opposite-side zones may coexist at the same price.
// The separate numeric zone map is reserved for price-axis label collision.
export function mobileHighlightEligible(object:{id:string;kind:string;price:number},visible:ReadonlySet<string>,roles:ReadonlyMap<string,string>):boolean {
 const role=roles.get(object.id);
 return visible.has(object.id)&&(role==="primary"||role==="secondary"||role==="context");
}

// Measure actual CSS-pixel allocation; never use window width to infer grid rows.
// For a two-row grid use a stable grid origin, not the moving second-row top.
export function nativePlotHeight(available:number,rows:number,chrome:number=0,gap:number=0):number|null {
 if(![available,rows,chrome,gap].every(Number.isFinite)||available<=0||!Number.isInteger(rows)||rows<1||rows>2||chrome<0||gap<0)return null;
 return Math.max(180,Math.floor((available-gap*(rows-1))/rows-chrome));
}

// Match the original price-axis admission threshold (12 CSS px).
// A close two-finger landing is provisional until an axis becomes usable.
export function pinchBaselineReady(dx:number,dy:number):boolean {
 return Number.isFinite(dx)&&Number.isFinite(dy)&&Math.max(Math.abs(dx),Math.abs(dy))>=12;
}
export function admitChartPointer(count:number,wasMultiTouch:boolean):boolean {
 return Number.isInteger(count)&&count>=0&&count<2&&!(count===1&&wasMultiTouch);
}

// After a time pan crosses its admission threshold, continue accepting samples
// back through zero so the chart returns to the original viewport.
export function panSampleActive(started:boolean,delta:number):boolean {
 return Number.isFinite(delta)&&(started||Math.abs(delta)>=3);
}

// A pointer stream owns the coordinate system in which it started.
// A fold, rotation, pane resize or scroll must not apply stale pixel deltas.
export type GestureGeometry={left:number;top:number;width:number;height:number;viewWidth:number;viewHeight:number};
export function sameGestureGeometry(a:GestureGeometry,b:GestureGeometry):boolean {
 const keys=['left','top','width','height','viewWidth','viewHeight'] as const;
 return a.width>0&&a.height>0&&a.viewWidth>0&&a.viewHeight>0&&b.width>0&&b.height>0&&b.viewWidth>0&&b.viewHeight>0&&keys.every(key=>Number.isFinite(a[key])&&Number.isFinite(b[key])&&Math.abs(a[key]-b[key])<=2);
}

// Owner P0: a positive-price chart must never render an empty manual scale.
type MobilePriceRange={low:number;high:number};
// Preserve deliberate price zoom, but do not let a mobile manual scale hide almost all history.
export function mobileMinimumVisible(rows:readonly MobilePriceRange[]):number{
 return rows.length?Math.min(rows.length,Math.max(3,Math.ceil(rows.length*.25))):0;
}
export function mobileManualRangeAllowed(range:MobilePriceRange|null,rows:readonly MobilePriceRange[]):boolean{
 return !!range&&rows.length>0&&Number.isFinite(range.low)&&Number.isFinite(range.high)&&range.low>0&&range.high>range.low&&Number.isFinite(range.high-range.low)&&visibleClosedCandles(rows,range.low,range.high)>=mobileMinimumVisible(rows);
}
export function mobileSafePriceRange(automatic:MobilePriceRange,manual:MobilePriceRange|null,rows:readonly MobilePriceRange[]):MobilePriceRange{
 if(manual&&mobileManualRangeAllowed(manual,rows))return manual;
 let observedLow=Infinity,observedHigh=-Infinity;
 for(const row of rows){if(Number.isFinite(row.low)&&Number.isFinite(row.high)&&row.low>0&&row.high>=row.low){observedLow=Math.min(observedLow,row.low);observedHigh=Math.max(observedHigh,row.high)}}
 if(!Number.isFinite(observedLow)||!Number.isFinite(observedHigh))return automatic;
 // AutoScale owns all observed closed rows, not merely one intersecting candle.
 const floor=Math.max(Number.MIN_VALUE,observedLow*.01);
 const positive={low:Math.max(automatic.low,floor),high:automatic.high};
 if(Number.isFinite(positive.low)&&Number.isFinite(positive.high)&&positive.low<=observedLow&&positive.high>=observedHigh&&positive.high>positive.low)return positive;
 const spread=Math.max(observedHigh-observedLow,observedHigh*.003);
 const padding=spread*.10;
 let low=Math.max(floor,observedLow-padding),high=Math.min(Number.MAX_VALUE,observedHigh+padding);
 // At the representable extremes padding may round to zero or overflow.
 // Keep the observed candles inside a positive, finite, nonzero range.
 if(high<=low){low=Math.max(Number.MIN_VALUE,observedLow/2);high=Math.min(Number.MAX_VALUE,observedHigh*2)}
 return {low,high};
}

// An inspector owns Escape before the chart workspace or application back handler.
export function chartInspectorEscape(event:{key:string;defaultPrevented?:boolean;isComposing?:boolean;repeat?:boolean;altKey?:boolean;ctrlKey?:boolean;metaKey?:boolean;shiftKey?:boolean}):boolean {
 return event.key==="Escape"&&!event.defaultPrevented&&!event.isComposing&&!event.repeat&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey;
}
