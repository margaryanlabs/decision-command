// In-memory workspace boundary. No persistent storage or server history.
export function workspaceScope(epoch,state,ai){
 return JSON.stringify([epoch,state==="verified"?"verified":"guest",ai===true]);
}
export function scopedValue(entry,scope,initial){
 return entry?.scope===scope?entry.value:initial();
}
export function updateScoped(entry,scope,current,update,initial){
 if(scope!==current)return entry;
 const previous=scopedValue(entry,scope,initial),value=update(previous);
 return entry?.scope===scope&&Object.is(value,previous)?entry:{scope,value};
}
