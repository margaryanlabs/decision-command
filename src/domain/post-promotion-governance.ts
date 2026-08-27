export type ProbationGovernanceLike={
 status:"ACTIVE"|"WATCH"|"ROLLBACK_REVIEW"|"COMPLETED"|"ROLLED_BACK";
 rollback_review_allowed:boolean;
};

export function probationRequiresHumanReview(probation:ProbationGovernanceLike|null|undefined):boolean{
 return probation?.status==="WATCH"||probation?.status==="ROLLBACK_REVIEW";
}

export function rollbackMayBeRequested(probation:ProbationGovernanceLike|null|undefined):boolean{
 return Boolean(probation?.status==="ROLLBACK_REVIEW"&&probation.rollback_review_allowed);
}

export function rollbackTwoPersonRuleSatisfied(requestedBy:string|null|undefined,approvedBy:string|null|undefined):boolean{
 return Boolean(requestedBy&&approvedBy&&requestedBy!==approvedBy);
}

export function probationMayAutoRollback():false{return false;}
export function probationMayAutoPromoteAnotherPolicy():false{return false;}
