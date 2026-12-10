/** Public methodology walkthrough only. No measured outcomes or grants. */
export const GENESIS_EXECUTION_STAGES=["BACKTEST","VALIDATION","PAPER","RISK_GATE","AUTHORIZED_LIVE","LEDGER"] as const;
export type ExecutionStage=typeof GENESIS_EXECUTION_STAGES[number];
export type ExecutionDemo=Readonly<{stage:0|1|2|3;blocked:boolean;liveAuthorized:false;orderPlaced:false}>;
export type ExecutionEvent="NEXT"|"RESET";
export function initialExecutionDemo():ExecutionDemo{
 return {stage:0,blocked:false,liveAuthorized:false,orderPlaced:false};
}
/** The public walkthrough cannot pass the gate. No simulated success is
 * written to an actual ledger, even after repeated NEXT requests. */
export function advanceExecutionDemo(state:ExecutionDemo,event:ExecutionEvent):ExecutionDemo{
 if(event==="RESET")return initialExecutionDemo();
 if(state.stage===3)return state.blocked?state:{...state,blocked:true,liveAuthorized:false,orderPlaced:false};
 const stage=(state.stage+1) as 1|2|3;
 return {stage,blocked:stage===3,liveAuthorized:false,orderPlaced:false};
}
