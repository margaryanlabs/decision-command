import type { RendererLayer } from "../../src/domain/chart-renderer-evidence.ts";
type Point = {x:number;y:number};
export type NativeMark = { id:string; a:Point; b:Point; label:string; candidate:boolean; dot:boolean };
/** Projection is shared by paint and hit testing. No click targets outside
 * visible geometry; confirmation cutoff is independent of native coordinates. */
export function extendedNativeMarks(layers: readonly RendererLayer[], cutoff:number,
  width:number,height:number, project:(time:number,price:number)=>Point|null):NativeMark[] {
  const marks:NativeMark[]=[];
  const valid=(p:Point|null):p is Point=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
  const inside=(p:Point)=>p.x>=0&&p.x<=width&&p.y>=0&&p.y<=height;
  const horizontal=(id:string,a:Point,b:Point,label:string,candidate:boolean)=>{
    if(a.y<0||a.y>height||Math.max(a.x,b.x)<0||Math.min(a.x,b.x)>width)return;
    marks.push({id,a:{x:Math.max(0,Math.min(width,a.x)),y:a.y},b:{x:Math.max(0,Math.min(width,b.x)),y:a.y},label,candidate,dot:false});
  };
  for(const layer of layers){
    if(!Number.isFinite(layer.confirmedAt)||layer.confirmedAt>cutoff)continue;
    if(layer.kind==="swing"){
      const p=project(layer.at,layer.price);
      if(valid(p)&&inside(p))marks.push({id:layer.id,a:p,b:p,label:layer.label,candidate:false,dot:true});
    }else if(layer.kind==="structure"){
      const a=project(layer.from,layer.boundaryPrice),b=project(layer.to,layer.boundaryPrice);
      const close=project(layer.to,layer.closePrice);
      if(!valid(close)||!inside(close))continue;
      if(valid(a)&&valid(b))horizontal(layer.id,a,b,"",layer.candidate);
      marks.push({id:layer.id,a:close,b:close,label:layer.label,candidate:layer.candidate,dot:true});
    }else if(layer.kind==="fibonacci"){
      for(const level of layer.levels){
        const a=project(layer.from,level.price);
        if(valid(a)&&a.x<=width)horizontal(layer.id,a,{x:width,y:a.y},String(level.ratio),false);
      }
    }
  }
  return marks;
}
export function extendedMarkHit(marks:readonly NativeMark[],point:Point):string|null {
  let id:string|null=null,best=10;
  for(const m of marks){
    const dx=m.b.x-m.a.x,dy=m.b.y-m.a.y,den=dx*dx+dy*dy;
    const t=den?Math.max(0,Math.min(1,((point.x-m.a.x)*dx+(point.y-m.a.y)*dy)/den)):0;
    const distance=Math.hypot(point.x-m.a.x-t*dx,point.y-m.a.y-t*dy);
    if(distance<best){id=m.id;best=distance;}
  }
  return id;
}
