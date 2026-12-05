/** The original full renderer remains mounted; only optional work is deferred. */
export function comparisonMiniDemand(reviewLayout:boolean,active:boolean,selected:boolean,open:boolean):boolean{
 return active&&(!reviewLayout||(selected&&open));
}
/** Preserve evidence for a visible pane if its overlay is enabled, even when unselected. */
export function comparisonEvidenceDemand(reviewLayout:boolean,active:boolean,selected:boolean,overlay:boolean):boolean{
 return active&&(!reviewLayout||selected||overlay);
}

// EMA/SMA are optional positive-price studies. Missing or malformed samples
// remain gaps at their original indices; they cannot poison candle extents.
export function comparisonStudyPrices(values:readonly (number|null)[]):(number|null)[]{
 return values.map(v=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:null);
}
// Divide before multiplying to avoid overflow in the SVG coordinate mapping.
export function comparisonPriceY(high:number,price:number,range:number):number{
 return 11+((high-price)/Math.max(Number.MIN_VALUE,range))*96;
}
