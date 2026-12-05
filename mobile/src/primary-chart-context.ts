/** Chart UI reference only. A historical viewport must never advertise a live receipt. */
export function primaryChartObservation<P extends {id:string}>({replay,extended,historical,visibleClose,latestClose,fetchedAt,sourceTrusted,resultStatus,point}:{replay:boolean;extended:boolean;historical:boolean;visibleClose:number|null;latestClose:number|null;fetchedAt:number|null|undefined;sourceTrusted:boolean;resultStatus:string;point:P|null}){
 const state=replay?"REPLAY":extended?"EXTENDED":historical?"REPLAY":!sourceTrusted&&resultStatus==="READY"?"STALE":resultStatus;
 const live=state==="READY"&&sourceTrusted;
 return {state,close:extended&&!replay?null:historical||replay?visibleClose:latestClose,fetchedAt:live?fetchedAt??null:null,selected:live?point?.id??null:null,point:live?point:null};
}
