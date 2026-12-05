/** Mobile is launched by application state, not standalone web query flags. */
export function chartLaunchSearch(native:boolean,search:string):string {
 return native?"":search;
}
