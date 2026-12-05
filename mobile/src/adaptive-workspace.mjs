// Geometry and navigation only; no private data or financial authority.
export const PANE_MIN=320;
export const PANE_GAP=12;
export function splitGeometry(width,preference){
 if(!Number.isFinite(width)||width<PANE_MIN*2+PANE_GAP)return null;
 const available=Math.floor(width-PANE_GAP);
 const desired=Number.isFinite(preference)?Math.max(35,Math.min(65,Math.round(preference))):50;
 const left=Math.max(PANE_MIN,Math.min(available-PANE_MIN,Math.round(available*desired/100)));
 return {left,right:available-left,ratio:Math.round(left/available*100)};
}
export function leftWorkspace(state){
 return state?.secondary&&[state.active,state.secondary].includes(state.leftPane)?state.leftPane:state.active;
}
export function focusWorkspace(state,tab){
 if(!state?.secondary||tab!==state.secondary)return state;
 return {...state,leftPane:leftWorkspace(state),active:tab,secondary:state.active};
}
export function copilotWorkspace(state,dual){
 return {...state,active:dual?'charts':'ai',secondary:dual?'ai':'charts',leftPane:'charts'};
}
export function paneOrder(state,tab,split){
 return split?(tab===leftWorkspace(state)?0:1):(tab===state.active?0:1);
}

export function visiblePaneSide(state,tab,split){
 if(!split||!state.secondary||![state.active,state.secondary].includes(tab))return undefined;
 return paneOrder(state,tab,true)===0?'left':'right';
}

// Container width must be measured; never infer two usable panes from screen width.
export function observePaneWidth({read,publish,requestFrame,cancelFrame,subscribe}){
 let stopped=false,frame=null,last=null;
 function measure(){
  if(stopped)return;
  let raw;try{raw=read()}catch{raw=0}
  const width=Number.isFinite(raw)&&raw>0?Math.floor(raw):0;
  if(width!==last){last=width;publish(width)}
 }
 function schedule(){if(stopped||frame!==null)return;frame=requestFrame(()=>{frame=null;measure()})}
 let unsubscribe;try{unsubscribe=subscribe(schedule)}catch{}
 measure();
 return {schedule,stop(){if(stopped)return;stopped=true;if(frame!==null){cancelFrame(frame);frame=null}unsubscribe?.()}};
}
