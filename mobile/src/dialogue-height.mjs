// CSS-pixel content budget for an independently scrollable AI pane.
// scrollTop cancels the host's scroll translation: scrolling must not resize the composer.
export function dialogueHeight({hostHeight,hostTop,rootTop,scrollTop=0,hostBottomPadding=0,parentBottomPadding=0}){
 const values=[hostHeight,hostTop,rootTop,scrollTop,hostBottomPadding,parentBottomPadding];
 if(!values.every(Number.isFinite)||hostHeight<=0||hostBottomPadding<0||parentBottomPadding<0)return null;
 const offset=Math.max(0,rootTop-hostTop+Math.max(0,scrollTop));
 const available=Math.floor(hostHeight-offset-hostBottomPadding-parentBottomPadding);
 return available>0?available:null;
}
