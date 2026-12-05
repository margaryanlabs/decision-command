/** The original full renderer remains mounted; only optional work is deferred. */
export function comparisonMiniDemand(reviewLayout:boolean,active:boolean,selected:boolean,open:boolean):boolean{
 return active&&(!reviewLayout||(selected&&open));
}
/** Preserve evidence for a visible pane if its overlay is enabled, even when unselected. */
export function comparisonEvidenceDemand(reviewLayout:boolean,active:boolean,selected:boolean,overlay:boolean):boolean{
 return active&&(!reviewLayout||selected||overlay);
}
