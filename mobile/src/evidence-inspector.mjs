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

// A receipt identifier can occur in several displayed sections. It is not a source count.
const validReceipt=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
export function evidenceIdentitySummary(rows){
 const groups=new Map();let withoutId=0;
 if(Array.isArray(rows))rows.forEach((row,index)=>{
  if(!row||typeof row!=='object')return;
  if(!validReceipt(row.id)){withoutId++;return}
  const group=groups.get(row.id)??{indices:[],tools:new Set(),states:new Set()};
  group.indices.push(index);
  if(typeof row.tool==='string')group.tools.add(row.tool);
  group.states.add(evidenceFilters.slice(1).includes(row.state)?row.state:'unknown');
  groups.set(row.id,group);
 });
 return {distinct:groups.size,repeated:[...groups.values()].filter(g=>g.indices.length>1).length,withoutId,groups};
}
export function evidenceCitationGroup(rows,number){
 if(!Array.isArray(rows)||!Number.isSafeInteger(number)||number<=0)return [];
 const row=rows.find(r=>r?.number===number&&validReceipt(r.id));
 if(!row)return [];
 return rows.flatMap((r,index)=>r?.number===number&&r.id===row.id?[index]:[]);
}
