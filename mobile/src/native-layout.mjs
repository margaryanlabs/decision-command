export const DUAL_MIN_WIDTH=680;
export function viewportState({width,height,visualHeight,visualScale=1,editable=false,visible=true}){
 const w=Number.isFinite(width)&&width>0?Math.floor(width):0;
 const h=Number.isFinite(height)&&height>0?Math.floor(height):0;
 const vh=Number.isFinite(visualHeight)&&visualHeight>0?Math.min(h,Math.floor(visualHeight)):h;
 const unzoomed=Number.isFinite(visualScale)&&Math.abs(visualScale-1)<.02;
 const keyboard=editable===true&&unzoomed&&h>0&&h-vh>=Math.max(120,h*.18);
 return {width:w,height:h,visualHeight:vh,keyboard,dual:w>=DUAL_MIN_WIDTH&&h>0&&!keyboard,visible:visible===true};
}
export function workspaceVisible(tab,active,secondary,layout){
 return layout.visible&&(tab===active||(layout.dual&&tab===secondary));
}
export function canVibrate({native,enabled,visible,reducedMotion}){
 return native===true&&enabled===true&&visible===true&&reducedMotion===false;
}

// Shared focus predicate for keyboard detection and pane promotion.
export function isEditableTarget(target){
 return !!target&&(target.isContentEditable===true||target.matches?.('textarea:not([disabled]):not([readonly]),input:not([disabled]):not([readonly]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]):not([type=range]):not([type=file]):not([type=color]):not([type=hidden])')===true);
}
