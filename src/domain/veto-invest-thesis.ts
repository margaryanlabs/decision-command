/** Local, exportable research history. Not a recommendation or an account-scoped database. */
export type ThesisDraft={hypothesis:string;support:string;counterevidence:string;invalidation:string};
export type ThesisEvidence={symbol:string;cik:number;periodEnd:string;filed:string;filingUrl:string};
export type ThesisRevision={version:number;createdAt:string;evidence:ThesisEvidence;draft:ThesisDraft};
const MAX=2000;
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function appendThesisRevision(history:readonly ThesisRevision[],evidence:ThesisEvidence,draft:ThesisDraft,now:string):ThesisRevision[]|null{
  if(!Number.isFinite(Date.parse(now))||new Date(now).toISOString()!==now||history.length>=50||!Number.isSafeInteger(evidence.cik)||evidence.cik<=0||!(/^[A-Z0-9][A-Z0-9.-]{0,11}$/).test(evidence.symbol)||!validDate(evidence.periodEnd)||!validDate(evidence.filed)||evidence.periodEnd>evidence.filed||evidence.filed>now.slice(0,10))return null;
  try{const u=new URL(evidence.filingUrl);if(u.protocol!=='https:'||u.hostname!=='www.sec.gov'||u.username||u.password||u.port||!u.pathname.startsWith('/Archives/edgar/data/'+evidence.cik+'/'))return null;}catch{return null;}
  if(history.some((r,i)=>r.version!==i+1||r.evidence.cik!==evidence.cik||r.evidence.symbol!==evidence.symbol||r.createdAt>now))return null;
  const cleaned={hypothesis:draft.hypothesis.trim(),support:draft.support.trim(),counterevidence:draft.counterevidence.trim(),invalidation:draft.invalidation.trim()};
  if(Object.values(cleaned).some(x=>!x||x.length>MAX))return null;
  const previous=history.at(-1);
  if(previous&&JSON.stringify(previous.draft)===JSON.stringify(cleaned)&&previous.evidence.filingUrl===evidence.filingUrl&&previous.evidence.periodEnd===evidence.periodEnd&&previous.evidence.filed===evidence.filed)return null;
  return [...history,{version:history.length+1,createdAt:now,evidence:{...evidence},draft:cleaned}];
}
export function exportThesisHistory(history:readonly ThesisRevision[]):string{
  return JSON.stringify({schema:'veto-invest/thesis-history/v1',scope:'LOCAL_RESEARCH_ONLY',revisions:history},null,2);
}
