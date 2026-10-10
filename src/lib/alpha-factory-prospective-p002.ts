/** AF-P002 is a dated public aggregate. Individual VETO replay IDs remain private. */
export const VETO_PROSPECTIVE_P002 = Object.freeze({
  protocol: "alpha-factory-prospective-p002-v1",
  status: "ONE_PRELABEL_EPISODE_MATURED_NEGATIVE_RESEARCH_RESULT",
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
  lastCheckedUTC:"2026-10-10T18:59:45.094007Z",
  resolvedFutureLabelsAsOf:2,
  actualOutcomeAsOf:{
    date:"2026-10-10T18:59:45.094007Z",
    verifiedSourceRows:2,
    sourceMarketEvents:1,
    selectedDirection:"LONG",
    selectedNetBps:-1.0069,
    longNetBps:-1.0069,
    shortNetBps:0.2943,
    selectedPositive:false,
    sourceReceiptUnchanged:true,
    receiptSha:"310409fbd9915e58a98e4351c91aa75a45625b3db8d538d1bccb554317935853",
  },
  scheduleIsRunning:false,
  databaseCronJobsConfigured:true,
  firstScheduledRunVerified:false,
  dbCronSmokeSucceeded:true,
  dbCronSmokeUTC:"2026-10-10T20:21:00Z",
  dbCronSmokeJobUnscheduleConfirmed:true,
  exactScienceSqlCronExecutionVerified:true,
  exactScienceSqlTestUTC:"2026-10-10T20:25:00Z",
  exactScienceSqlTestRuns:[
    {testJob:6,runId:90,command:"P002_PRELABEL_CAPTURE",status:"SUCCEEDED_ZERO_ROWS"},
    {testJob:7,runId:92,command:"P002_MATURED_OUTCOME",status:"SUCCEEDED_ZERO_ROWS"},
  ],
  temporaryScienceTestJobsRemoved:true,
  databaseCronVerifiedUTC:"2026-10-10T20:18:20.717025Z",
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
    { at:"2026-10-11T00:00:00Z",asset:"ETH",state:"SCHEDULED_NOT_YET_CAPTURED" },
    { at:"2026-10-11T06:00:00Z",asset:"SOL",state:"SCHEDULED_NOT_YET_CAPTURED" },
    { at:"2026-10-11T12:00:00Z",asset:"BNB",state:"SCHEDULED_NOT_YET_CAPTURED" },
    { at:"2026-10-11T18:00:00Z",asset:"XRP",state:"SCHEDULED_NOT_YET_CAPTURED" },
  ] as const,
  cautions:[
    "One source pair is a single market event, not two independent trials.",
    "The first two future labels matured AFTER source lock. Frozen LONG scored -1.0069 assumed-cost bps versus fixed SHORT +0.2943 bps: this is ONE adverse modeled event, not a strategy evaluation.",
    "PostgreSQL pg_cron capture and later-label jobs are enabled, but the first scheduled execution has not been verified.",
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
  {label:"Database science clock installed",pass:p.databaseCronJobsConfigured},
  {label:"First scheduled execution verified",pass:p.firstScheduledRunVerified},
  {label:"At least 20 separated slots spanning 28 days",pass:false},
  {label:"Point-in-time training snapshot attested",pass:p.trainingCacheAttested},
 ];
}

export function p002ActualVsBaselineBars() {
 const x=VETO_PROSPECTIVE_P002.actualOutcomeAsOf;
 const values=[
  {label:"FROZEN FORECAST",value:x.selectedNetBps},
  {label:"FIXED LONG",value:x.longNetBps},
  {label:"FIXED SHORT",value:x.shortNetBps},
 ];
 const scale=Math.max(...values.map(r=>Math.abs(r.value??0)),1);
 return values.map(r=>({...r,fraction:Math.abs(r.value??0)/scale,positive:(r.value??0)>0}));
}
