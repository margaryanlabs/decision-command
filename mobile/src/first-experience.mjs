// Installation-level welcome marker only. Never an identity, entitlement or trial grant.
export const FIRST_EXPERIENCE_KEY='veto-first-experience-v1';
export const WELCOME_STAGES=Object.freeze(['intelligence','markets','continuity','access']);
export function initialWelcome(storage){
 try{return storage?.getItem(FIRST_EXPERIENCE_KEY)==='complete'?'done':'intelligence'}catch{return 'intelligence'}
}
export function nextWelcome(stage){
 const index=WELCOME_STAGES.indexOf(stage);
 return index>=0&&index< WELCOME_STAGES.length-1?WELCOME_STAGES[index+1]:stage;
}
export function finishWelcome(storage,choice,identityState){
 if(choice!=='guest'&&!(choice==='sign-in'&&identityState==='signed-out'))return null;
 try{storage?.setItem(FIRST_EXPERIENCE_KEY,'complete')}catch{}
 return {stage:'done',tab:choice==='sign-in'?'you':'ai'};
}
