/** AF-P002 is a dated public aggregate. Individual VETO replay IDs remain private. */
export const VETO_PROSPECTIVE_P002 = Object.freeze({
  protocol: "alpha-factory-prospective-p002-v1",
  status: "FIRST_OUTCOME_PENDING_AS_OF_LAST_CHECK",
  ledger: "alpha-factory.prospective-p002",
  hypothesisAt: "2026-10-10T18:49:07.947266Z",
  protocolSha: "469cb32c31737aee7de2cb639e781ad646c8dd29239af3c0c12aeab09415bc6d",
  firstCapture: {
    slotUTC:"2026-10-10T18:00:00Z",
    capturedUTC:"2026-10-10T18:49:36.313309Z",
    asset:"BTC",
    candidateRows:2,
    distinctEvents:1,
    noForwardLabelsAtCapture:true,
    manifestSha:"92a5c9a5ce49ec5a064790dd91bec181889c4dc43dc2a1658ad81af1f53f5018",
    receiptSha:"e3141610d428334d550aa314b42d94ba0309b029fe26b831b4a5b59338f33810",
  },
  lastCheckedUTC:"2026-10-10T18:52:04.992641Z",
  resolvedFutureLabelsAsOf:0,
  actualOutcomeAsOf:null as null | {date:string;selectedNetBps:number|null;longNetBps:number;shortNetBps:number;receiptSha:string},
  scheduleIsRunning:false,
  workflowStagedInDraft:true,
  minimumMaturitySeconds:600,
  trialDaysGoal:28,
  separatedSlotsGoal:20,
  trainingCacheAttested:false,
  executionPermission:"NONE",
  scheduledSlotsUTC:[0,6,12,18] as const,
  assets:["BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","AAVE","SUI"] as const,
  slots:[
    { at:"2026-10-10T18:00:00Z",asset:"BTC",state:"SOURCE_FROZEN" },
    { at:"2026-10-11T00:00:00Z",asset:"ETH",state:"PLANNED_DORMANT" },
    { at:"2026-10-11T06:00:00Z",asset:"SOL",state:"PLANNED_DORMANT" },
    { at:"2026-10-11T12:00:00Z",asset:"BNB",state:"PLANNED_DORMANT" },
    { at:"2026-10-11T18:00:00Z",asset:"XRP",state:"PLANNED_DORMANT" },
  ] as const,
  cautions:[
    "One source pair is a single market event, not two independent trials.",
    "Future outcome absent at the timestamp last checked; no P002 alpha claim.",
    "Staged GitHub Actions schedule is not operating while PR #452 is draft.",
    "Twenty slots and 28 calendar days are collection targets, never automatic proof of profitability.",
    "Training-cache point-in-time provenance is not independently attested.",
    "No simulated result is a real broker paper fill or tradable profit."
  ],
});
export function p002ScheduleMarkers(){
 return VETO_PROSPECTIVE_P002.slots.map((s,i)=>({...s,index:i,complete:s.state==="SOURCE_FROZEN"}));
}
export function p002ScientificGates(){
 const p=VETO_PROSPECTIVE_P002;
 return [
  {label:"Registered research protocol",pass:true},
  {label:"First exact source reference locked before label",pass:true},
  {label:"Later observed and matched outcome",pass:p.actualOutcomeAsOf!==null},
  {label:"GitHub Actions research schedule running",pass:p.scheduleIsRunning},
  {label:"At least 20 separated slots spanning 28 days",pass:false},
  {label:"Point-in-time training snapshot attested",pass:p.trainingCacheAttested},
 ];
}
