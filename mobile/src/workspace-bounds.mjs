// Layout coordinates are CSS pixels, never market or chart data.
export function workspaceBounds(main, pane, visual, layout) {
 if(!main||!pane||!visual||!layout||![main.left,main.right,main.top,main.bottom,pane.left,pane.right,visual.left,visual.right,visual.top,visual.bottom,layout.width,layout.height].every(Number.isFinite)||layout.width<=0||layout.height<=0)return null;
 // Fixed controls occupy the visible main region vertically, not the scrolled
 // content rectangle. Clip all four edges to the layout viewport.
 const left=Math.max(0,main.left,pane.left,visual.left);
 const right=Math.min(layout.width,main.right,pane.right,visual.right);
 const top=Math.max(0,main.top,visual.top);
 const bottom=Math.min(layout.height,main.bottom,visual.bottom);
 if(right<=left||bottom<=top)return null;
 return {left,right:layout.width-right,bottom:layout.height-bottom,height:bottom-top};
}

const geometryKeys=['left','right','bottom','height'];
function setData(host,key,value){
 if(host.dataset[key]===value)return;
 if(value===undefined)delete host.dataset[key];
 else host.dataset[key]=value;
}
function setGeometry(host,name,value){
 const key='--mobile-workspace-'+name;
 const current=host.style.getPropertyValue(key);
 if(value===null){if(current)host.style.removeProperty(key);}
 else if(current!==value)host.style.setProperty(key,value);
}
export function clearWorkspaceMeasurement(host){
 setData(host,'workspaceMeasured',undefined);
 setData(host,'paneCompact',undefined);
 setData(host,'chartGridCompact',undefined);
 for(const name of geometryKeys)setGeometry(host,name,null);
}
export function applyWorkspaceMeasurement(host,width,bounds){
 if(!Number.isFinite(width)||width<=0){clearWorkspaceMeasurement(host);return false;}
 setData(host,'paneCompact',String(width<=900));
 setData(host,'chartGridCompact',String(width<600));
 // Do not remove and re-add unchanged CSS properties on scroll/resize.
 if(!bounds)setData(host,'workspaceMeasured',undefined);
 for(const name of geometryKeys)setGeometry(host,name,bounds?bounds[name]+'px':null);
 if(bounds)setData(host,'workspaceMeasured','true');
 return !!bounds;
}
