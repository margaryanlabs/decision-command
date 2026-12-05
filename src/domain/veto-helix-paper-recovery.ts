// Pure identity check for the QA Paper recovery boundary. No storage or dispatch authority.
type RunIdentity={runId:string;ownerId:string;symbol:string;status:string;sequence:number};
export function matchesPaperRecoveryIdentity(row:unknown,expected:RunIdentity,restored:RunIdentity):boolean{
  if(!row||typeof row!=='object'||Array.isArray(row)||!expected||!restored)return false;
  const r=row as Record<string,unknown>;
  return typeof expected.runId==='string'&&expected.runId.length>0&&
    typeof expected.ownerId==='string'&&expected.ownerId.length>0&&
    ['BTC','ETH','SOL'].includes(expected.symbol)&&
    r.id===expected.runId&&restored.runId===expected.runId&&
    r.owner_user_id===expected.ownerId&&restored.ownerId===expected.ownerId&&
    r.symbol===expected.symbol&&restored.symbol===expected.symbol&&
    ['RUNNING','PAUSED','RISK_HALTED'].includes(restored.status)&&r.status===restored.status&&
    Number.isSafeInteger(expected.sequence)&&expected.sequence>=0&&
    Number.isSafeInteger(restored.sequence)&&restored.sequence>=expected.sequence&&r.sequence===restored.sequence;
}
