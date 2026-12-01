// COP-015A: deterministic proposal from validated local AutoCharts projection.
export function proposeNativeDrawing(snapshot){
 if(snapshot?.status!=="READY_LOCAL"||snapshot.scope?.replay!==false||snapshot.remote!=="REFERENCE_ONLY"||snapshot.focus?.kind!=="OBJECT"||typeof snapshot.sliceKey!=="string"||!snapshot.sliceKey)return null;
 const o=snapshot.focus,limit=snapshot.scope.anchor_close_ms-1;
 const price=p=>Number.isFinite(p)&&p>0&&p<=1e12;
 if(typeof o.id!=="string"||!o.id||!Number.isSafeInteger(limit)||!Number.isSafeInteger(o.confirmedAt)||o.confirmedAt>limit||!Array.isArray(o.anchors)||!o.anchors.length||!Array.isArray(o.candleRefs)||!Array.isArray(o.evidenceRefs)||!o.anchors.every(a=>Number.isSafeInteger(a.time)&&Number.isSafeInteger(a.confirmedAt)&&a.time<=a.confirmedAt&&a.confirmedAt<=limit&&price(a.price)))return null;
 let kind,points;
 if(["support_zone","resistance_zone"].includes(o.objectKind)&&o.state==="ACTIVE"&&price(o.price)){
  kind="horizontal";points=[{time:o.anchors[0].time,price:o.price}];
 }else if(o.objectKind==="trendline"&&o.state==="ACTIVE"&&o.anchors.length===2){
  kind="trendline";points=o.anchors.map(a=>({time:a.time,price:a.price}));
 }else if(o.objectKind==="fibonacci"&&o.state==="ACTIVE"&&o.anchors.length===2){
  kind="fibonacci";points=o.anchors.map(a=>({time:a.time,price:a.price}));
 }else return null;
 if(points.length===2&&(points[0].time>=points[1].time||kind==="fibonacci"&&points[0].price===points[1].price))return null;
 return Object.freeze({version:"copilot-drawing-v1",sliceKey:snapshot.sliceKey,objectId:o.id,source:snapshot.source,objectKind:o.objectKind,kind,confirmedAt:o.confirmedAt,points:Object.freeze(points.map(p=>Object.freeze(p))),evidenceRefs:Object.freeze([...o.evidenceRefs])});
}
export function acceptNativeDrawing(proposal,current){
 const expected=proposeNativeDrawing(current);
 if(!expected||!proposal||typeof proposal!=="object")return null;
 // Only the freshly derived canonical geometry is returned. No arbitrary model coordinates.
 try{return JSON.stringify(proposal)===JSON.stringify(expected)?expected:null;}catch{return null;}
}
