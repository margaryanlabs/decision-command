// Display geometry for admitted EYE research, never forecasting or statistical inference.
export function correlationGeometry(window){
 if(window?.status!=='MEASURED'||![24,168].includes(window.hours)||window.samples!==window.hours||typeof window.correlation!=='number'||!Number.isFinite(window.correlation)||Math.abs(window.correlation)>1)return null;
 const position=50+50*window.correlation;
 return {position,left:Math.min(position,50),width:Math.abs(position-50),direction:window.correlation<0?'negative':window.correlation>0?'positive':'zero'};
}
export function historicalPathGeometry(report){
 if(report?.status!=='OBSERVED'||!Array.isArray(report.matches)||report.matches.length<3||report.matches.length>5)return null;
 const ids=new Set(),series=[];
 for(const m of report.matches){
  const v=m?.observedPath24hPct;
  if(!Number.isSafeInteger(m?.anchorCloseAt)||m.anchorCloseAt<1e12||m.anchorCloseAt>4102444800000||ids.has(m.anchorCloseAt)||!Array.isArray(v)||v.length!==25||v.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<=-100)||v[0]!==0||Math.abs(v[4]-m.outcome4hPct)>1e-7||Math.abs(v[24]-m.outcome24hPct)>1e-7||!Number.isFinite(m.outcome4hPct)||!Number.isFinite(m.outcome24hPct))return null;
  ids.add(m.anchorCloseAt);series.push({id:m.anchorCloseAt,values:v});
 }
 const values=series.flatMap(s=>s.values),low=Math.min(0,...values),high=Math.max(0,...values),span=high-low;
 if(!Number.isFinite(span))return null;
 const pad=Math.max(.1,span*.06),min=low-pad,max=high+pad;
 if(!Number.isFinite(max-min)||max<=min)return null;
 const y=value=>12+(max-value)/(max-min)*110;
 return {min,max,zero:y(0),series:series.map(s=>({id:s.id,points:s.values.map((v,i)=>[42+i*9.5,y(v)])}))};
}
