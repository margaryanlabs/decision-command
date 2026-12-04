import {useEffect,useMemo,useSyncExternalStore} from "react";
import type {ConsolidatedLedgerEvent} from "@/domain/consolidated-ledger";
import {loadDecisionMemory,reconcileDecisionMemory,saveDecisionMemory,currentDecisionMemoryScope,decisionMemoryRevision,subscribeDecisionMemory,type DecisionMemoryRecord} from "@/domain/decision-memory";

type Scope=ReturnType<typeof currentDecisionMemoryScope>;
type CloudState="LOCAL"|"SYNCING"|"SYNCED"|"UNAVAILABLE";
export function useDecisionMemory(events:ConsolidatedLedgerEvent[],eventScope:Scope=null):{records:DecisionMemoryRecord[];cloudState:CloudState}{
 const revision=useSyncExternalStore(subscribeDecisionMemory,decisionMemoryRevision,()=>0);
 const scope=currentDecisionMemoryScope();
 const records=useMemo(()=>loadDecisionMemory(scope),[scope,revision]);
 // Ledger events from an unscoped or previous owner must not alter this journal.
 const reconciled=useMemo(()=>scope&&eventScope===scope?reconcileDecisionMemory(records,events):records,[scope,eventScope,records,events]);
 useEffect(()=>{
  if(!scope||eventScope!==scope||scope!==currentDecisionMemoryScope())return;
  if(JSON.stringify(records)!==JSON.stringify(reconciled))saveDecisionMemory(reconciled,scope);
 },[scope,eventScope,records,reconciled]);
 const cloudState = "LOCAL" as const;
 return {records:reconciled,cloudState:scope?cloudState:"UNAVAILABLE"};
}
