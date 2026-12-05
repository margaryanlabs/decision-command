import {tabs} from './navigation.mjs';
import {leftWorkspace} from './adaptive-workspace.mjs';
import {SHEET_SIZES,copilotSheetActive} from './copilot-sheet.mjs';
// Only layout preferences, never dialogue contents, market evidence or credentials.
export function captureRoomReturn(state,sheet,scope){
 if(typeof scope!=='string'||!scope||!tabs.includes(state?.active))return null;
 const secondary=tabs.includes(state.secondary)&&state.secondary!==state.active?state.secondary:null;
 const layout={active:state.active,secondary,leftPane:leftWorkspace({...state,secondary})};
 return Object.freeze({scope,layout:Object.freeze(layout),sheet:SHEET_SIZES.includes(sheet)&&copilotSheetActive(sheet,false,layout)?sheet:null});
}
export function restoreRoomReturn(saved,scope,origin){
 if(saved?.scope!==scope||saved.layout?.active!==origin)return null;
 return captureRoomReturn(saved.layout,saved.sheet,scope);
}
