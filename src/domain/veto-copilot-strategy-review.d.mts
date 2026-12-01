import type {ValidationReport,ValidationCosts} from "./veto-charts-v113-validation.ts";
import type {VetoProofDeskResult,StrategyRelativeEvidence} from "./veto-proof-desk.ts";
export type StrategyReview=Readonly<{status:"WITHHELD";reason:"SOURCE"|"PROOF";tradeAuthorized:false}|{status:"HISTORICAL_REVIEW";symbol:string;interval:string;firstAt:number;lastAt:number;asOf:number;bars:number;fundingMethod:ValidationReport["fundingMethod"];costs:Readonly<ValidationCosts>;entries:readonly Readonly<Omit<StrategyRelativeEvidence,"eligibleForLive">>[];baseline:"BUY_HOLD";independentProof:false;eligibleForLive:false;tradeAuthorized:false;decision:"WAIT"}>;
export function projectStrategyReview(report:ValidationReport,proof:VetoProofDeskResult|null):StrategyReview;
