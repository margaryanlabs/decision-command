/** Educational balance-sheet DELTAS. Each scenario is independent, not a full banking simulator. */
export type MoneyScenario = "loan_creation" | "interbank_payment" | "principal_repayment";
export type AccountDeltas = {
  loans:number; reserves:number; deposits:number; equity:number;
};
export type BalanceScenario = { bankA:AccountDeltas; bankB:AccountDeltas; notes:string[]; amount:number };
const zero=():AccountDeltas=>({loans:0,reserves:0,deposits:0,equity:0});
export function calculateBalanceScenario(scenario:MoneyScenario,rawAmount:number):BalanceScenario {
  const amount=Number.isFinite(rawAmount)?Math.min(1_000_000,Math.max(1,Math.round(rawAmount))):1;
  const bankA=zero(),bankB=zero(); let notes:string[]=[];
  if(scenario==="loan_creation"){
    bankA.loans=amount;bankA.deposits=amount;
    notes=["New loan asset and matching customer-deposit liability at Bank A.",
      "No specific previous depositor is debited in this simplified transaction."];
  } else if(scenario==="interbank_payment"){
    bankA.reserves=-amount;bankA.deposits=-amount;
    bankB.reserves=amount;bankB.deposits=amount;
    notes=["Assumes an existing deposit at Bank A and sufficient settlement reserves.",
      "If reserves are insufficient, Bank A must obtain funding or other settlement arrangements."];
  } else {
    bankA.loans=-amount;bankA.deposits=-amount;
    notes=["Repayment of loan PRINCIPAL from an existing deposit in the SAME bank.",
      "Interest, interbank settlement and other flows are deliberately omitted."];
  }
  const check=(b:AccountDeltas)=>b.loans+b.reserves===b.deposits+b.equity;
  if(!check(bankA)||!check(bankB)) throw new Error("Balance sheet deltas must balance.");
  return {bankA,bankB,notes,amount};
}
