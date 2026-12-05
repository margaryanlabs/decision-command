// Default-off in-memory acceptance diagnostics. No analytics transport or durable identity.
export function createJourney(enabled){return enabled===true?{public:{launch:false,returningWelcome:false,welcomeCompleted:false,browserInstallEvent:false},owner:null,private:null}:null}
export function journeyPublic(state,event){
 if(!state||!Object.hasOwn(state.public,event)||state.public[event])return state;
 return {...state,public:{...state.public,[event]:true}};
}
export function journeyOwner(state,scope,current){
 if(!state)return state;
 const owner=current===true&&Number.isSafeInteger(scope)&&scope>=0?scope:null;
 if(state.owner===owner)return state;
 return {...state,owner,private:owner===null?null:{verified:true,firstObservedMs:null,within60s:null,savedHistoryOpened:false}};
}
export function journeyObserved(state,scope,first){
 if(!state||state.owner!==scope||!state.private||state.private.firstObservedMs!==null||!Number.isSafeInteger(first?.elapsedMs)||first.elapsedMs<0||first.within60s!==(first.elapsedMs<=60000))return state;
 return {...state,private:{...state.private,firstObservedMs:first.elapsedMs,within60s:first.within60s}};
}
export function journeyHistory(state,scope,current,validated){
 if(!state||state.owner!==scope||!state.private||current!==true||validated!==true||state.private.savedHistoryOpened)return state;
 return {...state,private:{...state.private,savedHistoryOpened:true}};
}
export function journeyView(state,scope,current){
 if(!state)return null;
 return {public:{...state.public},private:current===true&&scope!==null&&scope===state.owner&&state.private?{...state.private}:null};
}
