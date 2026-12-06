/** Mobile is launched by application state, not standalone web query flags. */
export function chartLaunchSearch(native:boolean,search:string):string {
 return native?"":search;
}

/** Extended research is mounted only in the active mobile chart workspace.
 * Keep the standalone web behavior, but fail closed for the mobile owner.
 */
export function extendedResearchAdmission(mobile:boolean,active:boolean):boolean {
 return mobile===true?active===true:true;
}
