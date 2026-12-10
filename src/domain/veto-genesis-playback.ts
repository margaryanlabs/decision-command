/** Local demonstration only; this never writes a decision to an account. */
export type GenesisClose=0|1|2;
export type GenesisPlayback={step:GenesisClose;playing:boolean;saved:boolean};
export type GenesisEvent="PLAY"|"PAUSE"|"TICK"|"RESET"|"SAVE"|{select:GenesisClose};
export const initialGenesisPlayback=(step:GenesisClose=1):GenesisPlayback=>({step,playing:false,saved:false});
export function advanceGenesisPlayback(state:GenesisPlayback,event:GenesisEvent):GenesisPlayback{
 if(typeof event==="object")return {step:event.select,playing:false,saved:false};
 switch(event){
  case "PLAY":return {step:state.step===2?0:state.step,playing:true,saved:false};
  case "PAUSE":return {...state,playing:false};
  case "RESET":return initialGenesisPlayback(0);
  case "TICK":{
   if(!state.playing||state.step===2)return state;
   const step:GenesisClose=state.step===0?1:2;
   return {step,playing:step!==2,saved:false};
  }
  case "SAVE":return state.step===2&&!state.playing?{...state,saved:true}:state;
 }
}
