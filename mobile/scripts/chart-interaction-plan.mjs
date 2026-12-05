/** Test input only: positions inside the observed candle clipping rectangle. */
export function touchPlan(rect,kind){
 const {left,top,right,bottom}=rect;
 if(![left,top,right,bottom].every(Number.isFinite)||right-left<100||bottom-top<60)throw Error('UNUSABLE_TOUCH_REGION');
 const point=(id,f)=>({id,x:left+(right-left)*f,y:top+(bottom-top)*.45});
 const steps=Array.from({length:9},(_,i)=>i/8);
 if(kind==='pan')return steps.map(t=>[point(1,.18+.64*t)]);
 if(kind==='pinch')return steps.map(t=>[point(1,.4-.23*t),point(2,.6+.23*t)]);
 throw Error('UNKNOWN_GESTURE');
}
export function validObservedViewport(v){
 return !!v&&Number.isInteger(v.bars)&&v.bars>=2&&Number.isFinite(v.end)&&v.end>0&&Number.isFinite(v.snapshot)&&v.snapshot>=v.end&&Number.isFinite(v.low)&&Number.isFinite(v.high)&&v.high>v.low&&v.visible>0&&v.observed===true&&(v.scale==='auto'||v.scale==='manual');
}
export function sameTimeWindow(a,b){return validObservedViewport(a)&&validObservedViewport(b)&&a.bars===b.bars&&a.end===b.end&&a.snapshot===b.snapshot&&a.interval===b.interval;}
