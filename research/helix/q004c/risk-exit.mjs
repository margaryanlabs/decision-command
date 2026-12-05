// Offline research primitives only. Never import into dispatch or weaken production risk limits.
export function sizeResearchPosition(x){
 const denied=reason=>({status:"NO_TRADE",reason,quantity:0,liveAuthorized:false,paperAuthorized:false});
 if(!x||!["LONG","SHORT"].includes(x.side))return denied("INVALID_SIDE");
 const keys=["equity","availableRisk","availableGross","entry","stop","frictionBps","fundingStressBps","riskFraction","grossFraction","quantityStep","minimumNotional"];
 if(keys.some(k=>typeof x[k]!=="number"||!Number.isFinite(x[k])))return denied("INVALID_INPUT");
 const {side,equity,availableRisk,availableGross,entry,stop,frictionBps,fundingStressBps,riskFraction,grossFraction,quantityStep,minimumNotional}=x;
 if(equity<=0||availableRisk<=0||availableGross<=0||entry<=0||stop<=0||frictionBps<0||frictionBps>100||fundingStressBps<0||fundingStressBps>100||riskFraction<=0||riskFraction>0.0025||grossFraction<=0||grossFraction>0.25||quantityStep<=0||minimumNotional<=0||(side==="LONG"?stop>=entry:stop<=entry))return denied("OUTSIDE_RESEARCH_BOUNDS");
 const riskBudget=Math.min(equity*riskFraction,availableRisk),grossBudget=Math.min(equity*grossFraction,availableGross),unitRisk=Math.abs(entry-stop)+(entry+stop)*frictionBps/10000+entry*fundingStressBps/10000;
 const steps=Math.floor(Math.min(riskBudget/unitRisk,grossBudget/entry)/quantityStep);
 if(!Number.isSafeInteger(steps)||steps<=0)return denied("INSUFFICIENT_SIZE");
 let quantity=steps*quantityStep;
 if(quantity*unitRisk>riskBudget||quantity*entry>grossBudget)quantity=(steps-1)*quantityStep;
 const notional=quantity*entry,modeledRisk=quantity*unitRisk;
 if(![notional,modeledRisk,quantity].every(Number.isFinite)||quantity<=0||notional<minimumNotional||modeledRisk>riskBudget||notional>grossBudget)return denied("INSUFFICIENT_OR_UNSAFE_SIZE");
 return {status:"RESEARCH_CANDIDATE",side,quantity,notional,modeledRisk,riskBudget,grossBudget,unitRisk,liveAuthorized:false,paperAuthorized:false};
}
export function researchStopExit(side,stop,bar,slippageBps){
 const result=(status,reason,price=null)=>({status,reason,modeledPrice:price,liveAuthorized:false,paperAuthorized:false});
 if(!["LONG","SHORT"].includes(side)||!Number.isFinite(stop)||stop<=0||!Number.isFinite(slippageBps)||slippageBps<0||slippageBps>100||!bar||![bar.open,bar.high,bar.low,bar.close].every(v=>Number.isFinite(v)&&v>0)||bar.high<Math.max(bar.open,bar.close,bar.low)||bar.low>Math.min(bar.open,bar.close))return result("UNKNOWN","INVALID_INPUT");
 const gap=side==="LONG"?bar.open<=stop:bar.open>=stop,touch=side==="LONG"?bar.low<=stop:bar.high>=stop;
 if(!gap&&!touch)return result("HOLD","STOP_NOT_TOUCHED");
 const ref=gap?bar.open:stop,price=ref*(1+(side==="LONG"?-1:1)*slippageBps/10000);
 if(!Number.isFinite(price)||price<=0)return result("UNKNOWN","INVALID_MODELED_PRICE");
 return result("EXIT_PROXY",gap?"AT_OR_BEYOND_STOP_OPEN":"INTRABAR_STOP_TOUCH",price);
}
