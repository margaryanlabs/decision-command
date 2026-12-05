// Local presentation only: do not infer a company, a report period or a verified fact.
export function documentWorkspaceRows(inspection,{metric='all',period='all'}={}){
 if(inspection?.state!=='csv-inspected'||inspection.source!=='USER_SUPPLIED'||inspection.verification!=='UNVERIFIED_CONTENT'||inspection.instrument!==null||!Array.isArray(inspection.observations)||inspection.observations.length>128)return null;
 const rows=inspection.observations;
 const metrics=[...new Set(rows.map(r=>r.metric))].sort();
 const periods=[...new Set(rows.map(r=>r.period_end))].sort().reverse();
 const selectedMetric=metrics.includes(metric)?metric:'all',selectedPeriod=periods.includes(period)?period:'all';
 return {metrics,periods,selectedMetric,selectedPeriod,total:rows.length,rows:rows.filter(r=>(selectedMetric==='all'||r.metric===selectedMetric)&&(selectedPeriod==='all'||r.period_end===selectedPeriod))};
}
