// UI navigation only. No OS bridge, history traps or implicit exit.
import {VETO_BRAND} from './mobile-brand.mjs';
export function internalBack({modalOpen,keyboard,editable,room,sheet,dual,active,secondary}){
 if(modalOpen)return null;
 if(keyboard===true&&editable===true)return 'dismiss-keyboard';
 if(room===true)return 'close-room';
 if(sheet===true)return 'close-copilot';
 if(dual===true&&secondary&&active!==secondary)return 'close-secondary';
 return null;
}
export function backKeyAllowed(event){
 return event?.key==='Escape'&&!event.defaultPrevented&&!event.repeat&&!event.isComposing&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey;
}
// Share only the canonical public product entry; never include a session or current route.
export const PUBLIC_SHARE=Object.freeze({title:VETO_BRAND.name,url:VETO_BRAND.url});
export function shareCapability(nav,visible){
 if(visible!==true||typeof nav?.share!=='function')return false;
 try{return typeof nav.canShare!=='function'||nav.canShare({...PUBLIC_SHARE})===true}catch{return false}
}
export async function sharePublicProduct(nav,visible){
 if(!shareCapability(nav,visible))return 'unavailable';
 try{await nav.share({...PUBLIC_SHARE});return 'shared'}catch(e){return e?.name==='AbortError'?'cancelled':'unavailable'}
}
