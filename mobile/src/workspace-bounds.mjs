// Layout coordinates are CSS pixels, never market or chart data.
export function workspaceBounds(main, pane, visual, layout) {
 const left=Math.max(main.left,pane.left,visual.left);
 const right=Math.min(main.right,pane.right,visual.right);
 const top=Math.max(main.top,visual.top);
 const bottom=Math.min(main.bottom,visual.bottom);
 if(![left,right,top,bottom,layout.width,layout.height].every(Number.isFinite)||right<=left||bottom<=top||layout.width<right||layout.height<bottom)return null;
 return {left,right:layout.width-right,bottom:layout.height-bottom,height:bottom-top};
}
