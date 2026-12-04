// Layout-only contract for the existing single AI workspace.
export const SHEET_SIZES=Object.freeze(['peek','half','full']);
export function copilotSheetActive(size,dual,state){
 return SHEET_SIZES.includes(size)&&!dual&&!!state&&[state.active,state.secondary].includes('charts')&&[state.active,state.secondary].includes('ai');
}
export function sheetGeometry(bounds,size,keyboard=false){
 if(!bounds||!SHEET_SIZES.includes(size)||![bounds.left,bounds.right,bounds.bottom,bounds.height].every(Number.isFinite)||bounds.left<0||bounds.right<0||bounds.bottom<0||bounds.height<1)return null;
 const effective=keyboard&&size!=='peek'?'full':size;
 const full=Math.floor(bounds.height);
 const height=effective==='peek'?Math.min(60,full):effective==='half'?Math.min(full,Math.max(280,Math.round(full*.56))):full;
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
