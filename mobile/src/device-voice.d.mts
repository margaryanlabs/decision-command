export type VoiceStatus = {state:"idle"|"starting"|"listening"|"speaking"|"speech-starting"|"permission"|"unavailable"|"timeout"|"draft-limit";id:string|null};
export type DeviceVoice = {listen:(locale:"ru"|"en",isCurrent?:()=>boolean)=>void;speak:(id:string,text:string,locale:"ru"|"en",isCurrent?:()=>boolean)=>void;stop:(notify?:boolean)=>void};
export function createDeviceVoice(env:Window,emit:(status:VoiceStatus)=>void,accept:(transcript:string)=>boolean):DeviceVoice;
export function appendDictation(draft:string,transcript:string):string|null;
export function localVoice(voices:SpeechSynthesisVoice[],locale:string):SpeechSynthesisVoice|null;
