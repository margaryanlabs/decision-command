// COP-024A: validate server archive index and selected canonical report identity; hash is not a client signature.
export function readCouncilArchiveIndex(raw){
 if(!raw||!Array.isArray(raw.runs)||raw.runs.length>20)return null;
 const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 const hash=x=>typeof x==="string"&&/^[0-9a-f]{64}$/i.test(x);
 const stamp=x=>typeof x==="string"&&x.length<=64&&/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(x)&&Number.isFinite(Date.parse(x));
 const seen=new Set(),out=[];
 for(const r of raw.runs){
  if(!r||!uuid(r.run_id)||seen.has(r.run_id.toLowerCase())||!stamp(r.finished_at)||!["COMPLETED","INCOMPLETE"].includes(r.status)||typeof r.model!=="string"||!r.model.trim()||r.model.length>160||!hash(r.evidence_hash)||!hash(r.report_hash))return null;
  seen.add(r.run_id.toLowerCase());out.push(Object.freeze({run_id:r.run_id,finished_at:r.finished_at,status:r.status,model:r.model,evidence_hash:r.evidence_hash,report_hash:r.report_hash}));
 }
 return Object.freeze(out);
}
export function archivedCouncilMatches(report,selected){
 return !!report&&!!selected&&report.archive_status==="SAVED"&&report.run_id===selected.run_id&&report.evidence_hash===selected.evidence_hash&&report.status===selected.status&&report.model===selected.model&&report.decision==="WAIT";
}
