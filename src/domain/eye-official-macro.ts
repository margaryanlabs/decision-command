import {verifyEyeMacroCalendar,type EyeMacroCalendar} from "./eye-macro-calendar.ts";
import {verifyEyeMacroStatistics,type EyeMacroStatistics} from "./eye-macro-statistics.ts";

export type EyeOfficialMacroDesk={
  source:"US_BLS";fetchedAt:number;
  calendar:EyeMacroCalendar;
  statistics:EyeMacroStatistics;
  consensusSource:null;
  consensusStatus:"NO_VERIFIED_PRERELEASE_CONSENSUS";
};
/** Accept only a consistent, fresh primary-source snapshot. */
export function verifyEyeOfficialMacroDesk(raw:unknown,now:number):EyeOfficialMacroDesk|null{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const x=raw as Record<string,unknown>;
  if(x["source"]!=="US_BLS"||
    x["consensusSource"]!==null||
    x["consensusStatus"]!=="NO_VERIFIED_PRERELEASE_CONSENSUS"||
    !Number.isSafeInteger(now)||
    typeof x["fetchedAt"]!=="number"||!Number.isSafeInteger(x["fetchedAt"])||
    now-x["fetchedAt"]>20*60000||x["fetchedAt"]>now+60000)return null;
  const calendar=verifyEyeMacroCalendar(x["calendar"],now);
  const statistics=verifyEyeMacroStatistics(x["statistics"],now);
  if(!calendar||!statistics)return null;
  return raw as EyeOfficialMacroDesk;
}
