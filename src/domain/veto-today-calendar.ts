import type {EyeMacroCalendar,EyeMacroRelease} from "./eye-macro-calendar.ts";

const DAY=86400000;
export type TodayCalendarView={
 status:"UNAVAILABLE"|"STALE"|"EMPTY"|"READY";
 upcoming:EyeMacroRelease[];
 elapsed:EyeMacroRelease[];
 fetchedAt:number|null;
};
/** Input comes from verifyEyeOfficialMacroDesk. Reclassify by current clock,
 * never interpret elapsed scheduled time as an actual publication. */
export function projectTodayCalendar(calendar:EyeMacroCalendar|null,now:number):TodayCalendarView{
 const empty=(status:TodayCalendarView["status"],fetchedAt:number|null=null):TodayCalendarView=>({status,upcoming:[],elapsed:[],fetchedAt});
 if(!calendar||calendar.source!=="BLS_ICAL"||calendar.timezone!=="America/New_York"||!Number.isSafeInteger(now)||now<=0||calendar.state==="UNAVAILABLE")return empty("UNAVAILABLE");
 const at=calendar.fetchedAt;
 if(!Number.isSafeInteger(at)||at<=0||at>now||now-at>20*60000)return empty("STALE");
 if(calendar.state!=="READY"&&calendar.state!=="EMPTY")return empty("UNAVAILABLE");
 const sorted=[...calendar.releases].sort((a,b)=>a.scheduledAt-b.scheduledAt||a.id.localeCompare(b.id));
 const upcoming=sorted.filter(r=>r.scheduledAt>now&&r.scheduledAt<=now+30*DAY).slice(0,4);
 const elapsed=sorted.filter(r=>r.scheduledAt<=now&&r.scheduledAt>=now-7*DAY).reverse().slice(0,2);
 return {status:upcoming.length||elapsed.length?"READY":"EMPTY",upcoming,elapsed,fetchedAt:at};
}
