/**
 * VETO Charts V79: batch *observed* SVG candle shapes by direction.
 *
 * Geometry is identical to the individual <line>/<rect> representations:
 * same source prices, x-axis, wick positions, minimum 1px body height,
 * 0.45px body corner radius and unmodified OHLCV-derived volume heights.
 * A batch reduces ~3*N SVG nodes to six <path> nodes. No extrapolation,
 * sampling or compression of the source candle series takes place.
 */
export type V79CandleGeometry = {
  open:number;high:number;low:number;close:number;volume:number;
};
export type V79PathBatch={
  bullWicks:string;bearWicks:string;
  bullBodies:string;bearBodies:string;
  bullVolumes:string;bearVolumes:string;
  renderedBars:number;
};
export type V79PathOptions={
  x:(index:number)=>number;
  y:(price:number)=>number;
  firstIndex:number;
  bar:number;
  volumeBottom:number;
  volumeHeight:number;
  maxVolume:number;
};
/** Emits a elliptical arc rounded-rectangle path, matching SVG <rect rx> corners. */
export function v79RoundedRectPath(left:number,top:number,width:number,height:number,radius=.45):string{
  if(![left,top,width,height,radius].every(Number.isFinite)||
    width<=0||height<=0)return "";
  const r=Math.min(Math.max(0,radius),width/2,height/2);
  const right=left+width,bottom=top+height;
  if(r===0)return `M${left} ${top}H${right}V${bottom}H${left}Z`;
  return `M${left+r} ${top}H${right-r}A${r} ${r} 0 0 1 ${right} ${top+r}V${bottom-r}A${r} ${r} 0 0 1 ${right-r} ${bottom}H${left+r}A${r} ${r} 0 0 1 ${left} ${bottom-r}V${top+r}A${r} ${r} 0 0 1 ${left+r} ${top}Z`;
}
export function v79BatchCandlePaths(
  rows:readonly V79CandleGeometry[],opts:V79PathOptions,
):V79PathBatch{
  const bullWicks:string[]=[],bearWicks:string[]=[];
  const bullBodies:string[]=[],bearBodies:string[]=[];
  const bullVolumes:string[]=[],bearVolumes:string[]=[];
  let renderedBars=0;
  for(let i=0;i<rows.length;i++){
    const row=rows[i]!;
    const x=opts.x(opts.firstIndex+i);
    const yHigh=opts.y(row.high),yLow=opts.y(row.low);
    const yTop=opts.y(Math.max(row.open,row.close));
    const bodyHeight=Math.max(1,Math.abs(opts.y(row.open)-opts.y(row.close)));
    const left=x-opts.bar/2;
    const fraction=row.volume/opts.maxVolume;
    const volumeBarHeight=fraction*opts.volumeHeight;
    // Drop corrupt geometry instead of drawing a NaN/Infinity SVG path.
    if(![x,yHigh,yLow,yTop,bodyHeight,volumeBarHeight,opts.bar].every(Number.isFinite)||
      opts.bar<=0||volumeBarHeight<0)continue;
    const rising=row.close>=row.open;
    (rising?bullWicks:bearWicks).push(`M${x} ${yHigh}V${yLow}`);
    (rising?bullBodies:bearBodies).push(v79RoundedRectPath(left,yTop,opts.bar,bodyHeight));
    if(volumeBarHeight>0)
      (rising?bullVolumes:bearVolumes).push(
        `M${left} ${opts.volumeBottom-volumeBarHeight}h${opts.bar}v${volumeBarHeight}h${-opts.bar}Z`
      );
    renderedBars++;
  }
  return {
    bullWicks:bullWicks.join(" "),bearWicks:bearWicks.join(" "),
    bullBodies:bullBodies.join(" "),bearBodies:bearBodies.join(" "),
    bullVolumes:bullVolumes.join(" "),bearVolumes:bearVolumes.join(" "),
    renderedBars,
  };
}


/** Closed marks use exactly the same coordinate math as the interaction layer.
 * The primitive geometry is independent of a live quote inside the scale. */
export type V79PlotGeometry={left:number;right:number;top:number;bottom:number;start:number;span:number;low:number;high:number};
export function v79PlotProjection({left,right,top,bottom,start,span,low,high}:V79PlotGeometry){
 const spread=high-low;
 return {
  x:(index:number)=>left+((index-start+0.5)*(right-left))/span,
  y:(price:number)=>top+((high-price)/spread)*(bottom-top),
 };
}
/** Single-entry view-local cache, never shared between charts or persisted.
 * A new rows array or any changed geometric scalar invalidates the batch.
 * Inputs are immutable snapshots supplied by the React chart owner. */
export function createV79ClosedMarkCache(){
 let lastRows:readonly V79CandleGeometry[]|null=null;
 let lastKey:readonly number[]|null=null;
 let last:V79PathBatch|null=null;
 return (rows:readonly V79CandleGeometry[],geometry:V79PlotGeometry,bar:number,volumeBottom:number,volumeHeight:number,maxVolume:number)=>{
  const key=[geometry.left,geometry.right,geometry.top,geometry.bottom,geometry.start,geometry.span,geometry.low,geometry.high,bar,volumeBottom,volumeHeight,maxVolume];
  if(last&&lastRows===rows&&lastKey&&key.every((v,i)=>v===lastKey![i]))return last;
  const {x,y}=v79PlotProjection(geometry);
  const value=v79BatchCandlePaths(rows,{x,y,firstIndex:geometry.start,bar,volumeBottom,volumeHeight,maxVolume});
  lastRows=rows;lastKey=key;last=value;
  return value;
 };
}
