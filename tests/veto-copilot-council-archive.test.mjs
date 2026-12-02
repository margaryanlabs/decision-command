import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readCouncilArchiveIndex,archivedCouncilMatches} from '../src/domain/veto-copilot-council-archive.mjs';
function cases(check){
 const r={run_id:"10000000-0000-4000-8000-000000000001",finished_at:"2026-12-01T08:00:00+00:00",status:"INCOMPLETE",model:"example",evidence_hash:"a".repeat(64),report_hash:"b".repeat(64)};
 const index=readCouncilArchiveIndex({runs:[r]});
 check(index?.length===1&&Object.isFrozen(index[0]),"immutable index");
 check(readCouncilArchiveIndex({runs:[]})?.length===0,"valid empty");
 check(readCouncilArchiveIndex({runs:[r,r]})===null,"duplicate");
 check(readCouncilArchiveIndex({runs:[{...r,finished_at:"2026-12-01"}]})===null,"ambiguous clock");
 check(readCouncilArchiveIndex({runs:[{...r,report_hash:null}]})===null,"missing receipt hash");
 check(readCouncilArchiveIndex({runs:[{...r,status:"pending"}]})===null,"unfinished");
 const p={...r,archive_status:"SAVED",decision:"WAIT"};
 check(archivedCouncilMatches(p,index[0]),"selected archived run");
 check(!archivedCouncilMatches({...p,archive_status:"NOT_CONFIGURED"},r),"not archived");
 check(!archivedCouncilMatches({...p,evidence_hash:"c".repeat(64)},r),"changed evidence");
 check(!archivedCouncilMatches({...p,run_id:"other"},r),"wrong run");
 check(!archivedCouncilMatches({...p,status:"COMPLETED"},r),"no status upgrade");
 check(!archivedCouncilMatches({...p,decision:"BUY"},r),"no execution");
}
test('COP-024A council archive scope and identity',()=>cases((ok,l)=>assert.ok(ok,l)));
