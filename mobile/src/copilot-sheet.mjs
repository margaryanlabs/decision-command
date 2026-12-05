// Layout-only contract for the existing single AI workspace.
export const SHEET_SIZES=Object.freeze(['peek','half','full']);
export function copilotSheetActive(size,dual,state){
 return SHEET_SIZES.includes(size)&&!dual&&!!state&&[state.active,state.secondary].includes('charts')&&[state.active,state.secondary].includes('ai');
}
export function sheetGeometry(bounds,size,keyboard=false){
 if(!bounds||!SHEET_SIZES.includes(size)||![bounds.left,bounds.right,bounds.bottom,bounds.height].every(Number.isFinite)||bounds.left<0||bounds.right<0||bounds.bottom<0||bounds.height<1)return null;
 const effective=keyboard&&size!=='peek'?'full':size;
 const full=Math.floor(bounds.height);
 const height=effective==='peek'?Math.min(84,full):effective==='half'?Math.min(full,Math.max(280,Math.round(full*.56))):full;
 return {left:bounds.left,right:bounds.right,bottom:bounds.bottom,height,effective};
}
export function nextSheetSize(size,delta){
 if(!SHEET_SIZES.includes(size)||!Number.isFinite(delta))return size;
 const index=SHEET_SIZES.indexOf(size);
 if(Math.abs(delta)<36)return size;
 return SHEET_SIZES[Math.max(0,Math.min(2,index+(delta<0?1:-1)))];
}

// The keyboard override is temporary. Resize controls operate on the user's preferred stop.
export function sheetControlState(preferred,effective){
 if(!SHEET_SIZES.includes(preferred)||!SHEET_SIZES.includes(effective))return null;
 return {preferred,effective,temporaryFull:effective==='full'&&preferred!=='full'};
}
export function sheetDragTarget(preferred,start,end){
 if(!SHEET_SIZES.includes(preferred)||!Number.isFinite(start)||!Number.isFinite(end))return preferred;
 return nextSheetSize(preferred,end-start);
}

// An in-progress drag belongs to one pointer and one measured CSS coordinate system.
function dragRect(rect){
 if(!rect||![rect.left,rect.top,rect.width,rect.height].every(Number.isFinite)||rect.width<=0||rect.height<=0)return null;
 return {left:rect.left,top:rect.top,width:rect.width,height:rect.height};
}
export function beginSheetDrag({id,y,preferred,effective,rect}){
 const bounds=dragRect(rect);
 return Number.isSafeInteger(id)&&id>=0&&Number.isFinite(y)&&sheetControlState(preferred,effective)&&bounds?{id,y,preferred,effective,bounds}:null;
}
export function finishSheetDrag(drag,{id,y,preferred,effective,rect}){
 const bounds=dragRect(rect);
 if(!drag||drag.id!==id||drag.preferred!==preferred||drag.effective!==effective||!bounds||!drag.bounds||!Number.isFinite(y))return preferred;
 if(Object.keys(bounds).some(key=>!Number.isFinite(drag.bounds[key])||Math.abs(bounds[key]-drag.bounds[key])>1))return preferred;
 return sheetDragTarget(preferred,drag.y,y);
}

// Discrete slider keys control the preferred stop, never the temporary keyboard override.
export function sheetKeyTarget(preferred,event){
 if(!SHEET_SIZES.includes(preferred)||!event||event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return null;
 switch(event.key){
  case 'Home':return 'peek';case 'End':return 'full';
  case 'ArrowUp':case 'ArrowRight':return nextSheetSize(preferred,-36);
  case 'ArrowDown':case 'ArrowLeft':return nextSheetSize(preferred,36);
  default:return null;
 }
}
