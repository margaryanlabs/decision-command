import type {NativePlanLevel,NativePlanLine,NativeHelixMark} from "../../src/domain/chart-terminal-native-model.ts";

type Adapter={
  y:(price:number)=>number|null; x:(time:number)=>number|null; price:(y:number)=>number|null;
  width:()=>number;height:()=>number;
  onPrice:(level:NativePlanLevel,price:number)=>void;onHelix:()=>void;
  preview:(level:NativePlanLevel,price:number|null)=>void;
};

/** DOM controls over native plot coordinates; pointer capture never creates orders.
 * Keep a single draft edit until release; cancel on invalidation or Escape. */
export function mountNativePlanControls(host:HTMLElement,adapter:Adapter){
  const layer=document.createElement("div");layer.className="vcp-native-plan-layer";host.append(layer);
  let lines:readonly NativePlanLine[]=[],mark:NativeHelixMark|null=null,editable=false,ru=false,frame=0;
  let active:{level:NativePlanLevel;pointer:number;button:HTMLButtonElement;value:number;initial:number;startY:number;moved:boolean}|null=null;
  const buttons=new Map<NativePlanLevel,HTMLButtonElement>();
  const marker=document.createElement("button");marker.type="button";marker.className="vcp-native-helix-mark";marker.hidden=true;
  marker.addEventListener("click",e=>{e.stopPropagation();if(mark)adapter.onHelix();});layer.append(marker);
  const cancel=()=>{const drag=active;active=null;if(drag){adapter.preview(drag.level,null);if(drag.button.hasPointerCapture(drag.pointer))drag.button.releasePointerCapture(drag.pointer);}schedule();};
  const move=(e:PointerEvent)=>{if(active?.pointer!==e.pointerId)return;e.preventDefault();e.stopPropagation();
    if(!active.moved&&Math.abs(e.clientY-active.startY)<4)return;
    active.moved=true;
    const y=Math.max(0,Math.min(adapter.height(),e.clientY-host.getBoundingClientRect().top));
    const p=adapter.price(y);if(p!=null&&Number.isFinite(p)&&p>0){active.value=p;adapter.preview(active.level,p);active.button.style.top=y+"px";}};
  const release=(e:PointerEvent)=>{if(active?.pointer!==e.pointerId)return;move(e);const drag=active;cancel();if(drag&&editable&&drag.moved&&drag.value!==drag.initial)adapter.onPrice(drag.level,Number(drag.value.toPrecision(10)));};
  const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"&&active)cancel();};
  window.addEventListener("keydown",escape);
  function refresh(){
    frame=0;
    for(const [level,button] of buttons){if(!lines.some(line=>line.level===level)||!editable){button.remove();buttons.delete(level);}}
    for(const line of lines){
      if(!editable)continue;
      let button=buttons.get(line.level);
      if(!button){button=document.createElement("button");button.type="button";button.className="vcp-native-plan-handle";button.dataset["nativePlanLevel"]=line.level;
        button.addEventListener("pointerdown",e=>{const current=lines.find(p=>p.level===line.level);if(!editable||!current||!e.isPrimary||e.button!==0)return;e.preventDefault();e.stopPropagation();cancel();active={level:line.level,pointer:e.pointerId,button:button!,value:current.price,initial:current.price,startY:e.clientY,moved:false};try{button!.setPointerCapture(e.pointerId);}catch{cancel();}});
        button.addEventListener("pointermove",move);button.addEventListener("pointerup",release);button.addEventListener("pointercancel",cancel);
        button.addEventListener("lostpointercapture",()=>{if(active?.button===button)cancel();});
        button.addEventListener("click",e=>{e.stopPropagation();e.preventDefault();});
        buttons.set(line.level,button);layer.append(button);
      }
      const title=({entry:ru?"Вход":"Entry",stop:ru?"Стоп":"Stop",target:ru?"Цель":"Target"})[line.level];
      button.textContent=title;button.setAttribute("aria-label",title+(ru?" · перетащить":" · drag price"));button.tabIndex=-1;
      if(active?.level===line.level)continue;
      const y=adapter.y(line.price);button.hidden=y==null||y<12||y>adapter.height()-12;
      if(y!=null){button.style.top=y+"px";button.style.left=Math.max(0,adapter.width()-72)+"px";}
    }
    const x=mark?adapter.x(mark.time):null;
    marker.hidden=!mark||x==null||x<0||x>adapter.width();
    if(mark&&x!=null&&!marker.hidden){marker.textContent="HELIX PAPER · "+mark.action;marker.style.left=Math.min(x,Math.max(0,adapter.width()-145))+"px";marker.style.setProperty("--helix-offset",(x-Math.min(x,Math.max(0,adapter.width()-145)))+"px");marker.style.setProperty("--helix-height",adapter.height()+"px");marker.setAttribute("aria-label","HELIX PAPER · "+mark.action);}
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(refresh);}
  const observer=new ResizeObserver(schedule);observer.observe(host);
  host.addEventListener("pointermove",schedule,{passive:true});host.addEventListener("wheel",schedule,{passive:true});
  return {set(next:readonly NativePlanLine[],nextMark:NativeHelixMark|null,canEdit:boolean,russian:boolean){const drag=active;if(drag&&(!canEdit||!next.some(p=>p.level===drag.level&&p.price===drag.initial)))cancel();lines=next;mark=nextMark;editable=canEdit;ru=russian;schedule();},schedule,dispose(){cancel();if(frame)cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener("keydown",escape);host.removeEventListener("pointermove",schedule);host.removeEventListener("wheel",schedule);layer.remove();}};
}
