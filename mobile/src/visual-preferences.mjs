// Only visual preferences may survive a restart. No user/session data.
export const PREF_KEY="veto-mobile-visual-v1";
export function visualPreferences(raw){
 const v=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw:{};
 return {language:v.language==="ru"?"ru":"en",split:Number.isFinite(v.split)?Math.min(65,Math.max(35,Math.round(v.split))):50};
}
export function readVisualPreferences(storage){
 try{return visualPreferences(JSON.parse(storage.getItem(PREF_KEY)??"null"))}catch{return visualPreferences(null)}
}
export function writeVisualPreferences(storage,value){
 try{storage.setItem(PREF_KEY,JSON.stringify(visualPreferences(value)));return true}catch{return false}
}
// Keep both sides useful on narrow unfolded devices; ratios are preferences, not layout overrides.
export function splitPercent(value,available){
 const requested=visualPreferences({split:value}).split;
 if(!Number.isFinite(available)||available<640)return 50;
 const minimum=Math.min(50,Math.ceil(320/available*100));
 return Math.max(minimum,Math.min(100-minimum,requested));
}
// Track the tallest observed layout viewport per width/orientation while not typing.
export function keyboardBaseline(previous,{width,height,editable}){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return null;
 if(!previous||Math.abs(width-previous.width)>32)return {width,height};
 return {width,height:editable?Math.max(previous.height,height):height};
}
