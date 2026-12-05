// Deliberately narrow export: preferences only, not account data or financial research.
import {visualPreferences} from './visual-preferences.mjs';
import {normalizeReturn} from './return-experience.mjs';
import {normalizePreferences} from './personal-experience.mjs';
export function deviceSettingsExport({language,split,light,returnPreference,profile,verified,current,includePersonal}){
 const appearance=visualPreferences({language,split}),resume=normalizeReturn(returnPreference);
 return {version:'veto-mobile-preferences-v1',scope:'preferences-only',device:{...appearance,theme:light===true?'light':'dark',resumePublicWorkspace:resume.resume},sessionPreferences:includePersonal===true&&verified===true&&current===true?normalizePreferences(profile):null};
}
export function resetDevicePreferences(){
 return {language:'en',split:50,light:false,returnPreference:{resume:false,tab:'ai'}};
}
