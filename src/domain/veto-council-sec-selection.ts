/** Select the latest completed annual report without silently falling back to an older filing. */
export type SecAnnualIdentity={start:string;end:string;filed:string;filingUrl:string};
const DAY=86400000;
const date=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function selectCouncilAnnual<T extends SecAnnualIdentity>(reports:readonly T[],cik:number,asOf:string):T|null{
  if(!Number.isSafeInteger(cik)||cik<=0||!date(asOf)||!reports.length||reports.length>5)return null;
  const ends=new Set<string>();
  for(const r of reports){
    if(!date(r.start)||!date(r.end)||!date(r.filed)||r.end>r.filed||r.filed>asOf||ends.has(r.end))return null;
    const length=(Date.parse(r.end)-Date.parse(r.start))/DAY+1;
    if(length<350||length>380)return null;
    ends.add(r.end);
  }
  const latest=[...reports].sort((a,b)=>b.end.localeCompare(a.end))[0]!;
  // Annual data may lag the fiscal end, but an older-than-18-month report is not current context.
  if(Date.parse(asOf)-Date.parse(latest.end)>550*DAY)return null;
  try{
    const url=new URL(latest.filingUrl);
    if(url.protocol!=="https:"||url.hostname!=="www.sec.gov"||url.username||url.password||url.port||!url.pathname.startsWith("/Archives/edgar/data/"+cik+"/"))return null;
  }catch{return null;}
  return latest;
}
