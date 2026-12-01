import type {reviewChartPositionDraft,tradeRiskPreview,ChartDraftRiskReason} from "./veto-trade-risk-preview.ts";
export type GuardianFinding=ChartDraftRiskReason|"MODEL_UNAVAILABLE"|"TARGET_MISSING"|"HIGH_LEVERAGE_REVIEW"|"INVALID_RR_POLICY"|"NET_RR_UNAVAILABLE"|"NET_RR_BELOW_POLICY";
export function reviewGuardian(review:ReturnType<typeof reviewChartPositionDraft>,preview:ReturnType<typeof tradeRiskPreview>,minimumRR:number|null):Readonly<{state:"WAIT"|"MODEL_REVIEW_ONLY";findings:readonly GuardianFinding[];tradeAuthorized:false;firewallAdmission:"NOT_REQUESTED"}>;
