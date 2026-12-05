const tabs=['ai','markets','charts','activity','you'];
const tabFor=kind=>kind==='portfolio'?'you':['global','invest','eye','instrument'].includes(kind)?'markets':null;
const symbolOk=s=>typeof s==='string'&&s.length>0&&s.length<=64&&!/[\s\x00-\x1f?#&]/.test(s);
export function enterResearchRoom(stack,state,kind,symbol){
 const tab=tabFor(kind);
 if(!tab||!Array.isArray(stack)||stack.length>=8||!tabs.includes(state?.active)||symbol!==undefined&&!symbolOk(symbol)||kind==='instrument'&&!symbolOk(symbol))return null;
 const last=stack.at(-1);
 if(last?.kind===kind&&last.symbol===symbol)return null;
 const origin=stack.length?stack[0].origin:state.active;
 if(!tabs.includes(origin))return null;
 return {tab,rooms:[...stack,{kind,symbol,origin}]};
}
export function leaveResearchRoom(stack){
 if(!Array.isArray(stack)||!stack.length||stack.length>8||!tabs.includes(stack[0]?.origin)||stack.some(r=>!r||!tabFor(r.kind)||r.origin!==stack[0].origin))return null;
 const rooms=stack.slice(0,-1);
 return {rooms,tab:rooms.length?tabFor(rooms.at(-1).kind):stack[0].origin};
}
