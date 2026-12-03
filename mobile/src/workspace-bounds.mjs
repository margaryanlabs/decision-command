// Layout coordinates are CSS pixels, never market or chart data.
export function workspaceBounds(main, pane, visual, layout) {
 const left=Math.max(main.left,pane.left,visual.left);
 const right=Math.min(main.right,pane.right,visual.right);
 const top=Math.max(main.top,visual.top);
 const bottom=Math.min(main.bottom,visual.bottom);
 if(![left,right,top,bottom,layout.width,layout.height].every(Number.isFinite)||right<=left||bottom<=top||layout.width<right||layout.height<bottom)return null;
 return {left,right:layout.width-right,bottom:layout.height-bottom,height:bottom-top};
}

const geometryKeys=['left','right','bottom','height'];
export function clearWorkspaceMeasurement(host){
 delete host.dataset.workspaceMeasured;
 delete host.dataset.paneCompact;
 delete host.dataset.chartGridCompact;
 for(const name of geometryKeys)host.style.removeProperty('--mobile-workspace-'+name);
}
export function applyWorkspaceMeasurement(host,width,bounds){
 clearWorkspaceMeasurement(host);
 if(!Number.isFinite(width)||width<=0)return false;
 host.dataset.paneCompact=String(width<=900);
 host.dataset.chartGridCompact=String(width<600);
 if(!bounds)return false;
 for(const name of geometryKeys)host.style.setProperty('--mobile-workspace-'+name,bounds[name]+'px');
 host.dataset.workspaceMeasured='true';
 return true;
}
