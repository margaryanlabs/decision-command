// Count presentation rows, not independent sources or verified claims.
export const evidenceFilters=Object.freeze(['all','observed','historical','unavailable','unknown']);
export function evidenceInspector(rows,filter='all'){
 const counts={all:0,observed:0,historical:0,unavailable:0,unknown:0};
 const entries=[];
 const selected=evidenceFilters.includes(filter)?filter:'all';
 if(Array.isArray(rows))rows.forEach((row,index)=>{
  if(!row||typeof row!=='object')return;
  const state=evidenceFilters.slice(1).includes(row.state)?row.state:'unknown';
  counts.all++;counts[state]++;
  if(selected==='all'||selected===state)entries.push({row,index,state});
 });
 return {counts,entries,selected};
}
