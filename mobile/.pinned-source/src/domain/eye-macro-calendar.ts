/**
 * US BLS official release calendar (iCalendar).
 * Calendar entries are scheduled times, NOT confirmed publication times.
 * Source is BLS, timezone is explicitly America/New_York or UTC.
 */
export type EyeMacroReleaseKind="CPI"|"EMPLOYMENT"|"PPI";
export type EyeMacroRelease={
  id:string;kind:EyeMacroReleaseKind;titleEn:string;titleRu:string;
  scheduledAt:number;timeBasis:"BLS_CALENDAR";
  scheduleUrl:string;releaseUrl:string;
  state:"UPCOMING"|"RECENTLY_SCHEDULED";
};
export type EyeMacroCalendar={
  source:"BLS_ICAL";state:"READY"|"EMPTY"|"UNAVAILABLE";
  fetchedAt:number;timezone:"America/New_York";
  releases:EyeMacroRelease[];
};
const CALENDAR_URL="https://www.bls.gov/schedule/news_release/bls.ics";
const SOURCES:Record<EyeMacroReleaseKind,{en:string;ru:string;url:string}>={
  CPI:{en:"Consumer Price Index",ru:"Индекс потребительских цен (CPI)",
    url:"https://www.bls.gov/schedule/news_release/cpi.htm"},
  EMPLOYMENT:{en:"Employment Situation",ru:"Отчёт о занятости США",
    url:"https://www.bls.gov/schedule/news_release/empsit.htm"},
  PPI:{en:"Producer Price Index",ru:"Индекс цен производителей (PPI)",
    url:"https://www.bls.gov/schedule/news_release/ppi.htm"}
};
const tz="America/New_York" as const;
export const emptyEyeMacroCalendar=():EyeMacroCalendar=>({
  source:"BLS_ICAL",state:"UNAVAILABLE",fetchedAt:0,timezone:tz,releases:[]
});
const parseKind=(title:string):EyeMacroReleaseKind|null=>{
  if(/\bconsumer price index\b|\bCPI\b/i.test(title))return "CPI";
  if(/\bemployment situation\b/i.test(title))return "EMPLOYMENT";
  if(/\bproducer price index\b|\bPPI\b/i.test(title))return "PPI";
  return null;
};
const formatter=new Intl.DateTimeFormat("en-GB",{
  timeZone:tz,hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",
  hour:"2-digit",minute:"2-digit",second:"2-digit"
});
function easternToEpoch(year:number,month:number,day:number,hour:number,minute:number,second:number){
  const localUtc=Date.UTC(year,month-1,day,hour,minute,second);
  if(!Number.isFinite(localUtc))return null;
  // Compute zone offset for this local wall-time. Noon or release 8:30
  // avoids ambiguity at the fall DST transition; validate round-trip.
  let guess=localUtc;
  for(let i=0;i<3;i++){
    const parts=formatter.formatToParts(new Date(guess));
    const by:Record<string,number>={};
    for(const part of parts)if(part.type!=="literal")by[part.type]=Number(part.value);
    const wall=Date.UTC(Number(by["year"]),Number(by["month"])-1,
      Number(by["day"]),Number(by["hour"]),Number(by["minute"]),Number(by["second"]));
    guess+=localUtc-wall;
  }
  const check=formatter.formatToParts(new Date(guess));
  const expected={year,month,day,hour,minute,second};
  for(const part of check){
    if(part.type in expected&&Number(part.value)!==expected[part.type as keyof typeof expected])
      return null;
  }
  return guess;
}
function parseIcsDate(value:string,rule:string):number|null {
  const m=value.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(Z?)$/);
  if(!m)return null;
  const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]),
    hour=Number(m[4]),minute=Number(m[5]),second=Number(m[6]);
  if(![year,month,day,hour,minute,second].every(Number.isSafeInteger)||
    month<1||month>12||day<1||day>31||hour>23||minute>59||second>59)return null;
  const localDate=Date.UTC(year,month-1,day,hour,minute,second);
  const check=new Date(localDate);
  if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||
    check.getUTCDate()!==day)return null;
  if(m[7]==="Z")return localDate;
  if(!/TZID=(America\/New_York|US\/Eastern|US-Eastern)/i.test(rule))return null;
  return easternToEpoch(year,month,day,hour,minute,second);
}
/** BLS may change its calendar. No inferred 8:30 AM defaults allowed. */
export function normalizeEyeMacroCalendar(raw:unknown,now:number):EyeMacroCalendar{
  const fail=emptyEyeMacroCalendar();
  if(typeof raw!=="string"||raw.length>800000||raw.length<35||
     !Number.isSafeInteger(now)||!raw.includes("BEGIN:VCALENDAR"))return fail;
  // RFC 5545 folded lines.
  const unfolded=raw.replace(/\r?\n[ \t]/g,"");
  const blocks=unfolded.split("BEGIN:VEVENT").slice(1,1000);
  const releases:EyeMacroRelease[]=[];
  const seen=new Set<string>();
  for(const block of blocks){
    const text=block.split("END:VEVENT",1)[0]??"";
    const summary=text.match(/(?:^|\r?\n)SUMMARY:(.*?)(?:\r?\n|$)/i)?.[1]?.trim()??"";
    const kind=parseKind(summary);
    if(!kind)continue;
    const start=text.match(/(?:^|\r?\n)(DTSTART[^:\r\n]*):([^\r\n]+)/i);
    if(!start)continue;
    const at=parseIcsDate(start[2]!.trim(),start[1]!);
    if(at===null||at<now-10*86400000||at>now+100*86400000)continue;
    const id=kind+":"+at;
    if(seen.has(id))continue;
    seen.add(id);
    const def=SOURCES[kind];
    releases.push({id,kind,titleEn:def.en,titleRu:def.ru,scheduledAt:at,
      timeBasis:"BLS_CALENDAR",scheduleUrl:CALENDAR_URL,releaseUrl:def.url,
      state:at>now?"UPCOMING":"RECENTLY_SCHEDULED"});
  }
  releases.sort((a,b)=>a.scheduledAt-b.scheduledAt||a.id.localeCompare(b.id));
  return {source:"BLS_ICAL",state:releases.length?"READY":"EMPTY",fetchedAt:now,
    timezone:tz,releases:releases.slice(0,25)};
}
export function verifyEyeMacroCalendar(raw:unknown,now:number):EyeMacroCalendar|null{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const x=raw as Record<string,unknown>;
  if(x["source"]!=="BLS_ICAL"||x["timezone"]!==tz||
    !["READY","EMPTY","UNAVAILABLE"].includes(String(x["state"]))||
    !Array.isArray(x["releases"])||x["releases"].length>25)return null;
  if(x["state"]==="UNAVAILABLE")return x["fetchedAt"]===0&&x["releases"].length===0?raw as EyeMacroCalendar:null;
  const observed=x["fetchedAt"];
  if(typeof observed!=="number"||!Number.isSafeInteger(observed)||
     now-observed>20*60000||observed>now+60000)return null;
  const used=new Set<string>();
  for(const entry of x["releases"]){
    if(!entry||typeof entry!=="object")return null;
    const r=entry as Record<string,unknown>;
    if(typeof r["kind"]!=="string"||!["CPI","EMPLOYMENT","PPI"].includes(r["kind"])||
      typeof r["scheduledAt"]!=="number"||!Number.isSafeInteger(r["scheduledAt"])||
      r["scheduledAt"]<now-11*86400000||r["scheduledAt"]>now+101*86400000||
      r["id"]!==r["kind"]+":"+r["scheduledAt"]||used.has(String(r["id"]))||
      r["timeBasis"]!=="BLS_CALENDAR"||r["scheduleUrl"]!==CALENDAR_URL||
      r["releaseUrl"]!==SOURCES[r["kind"] as EyeMacroReleaseKind].url||
      r["titleEn"]!==SOURCES[r["kind"] as EyeMacroReleaseKind].en||
      r["titleRu"]!==SOURCES[r["kind"] as EyeMacroReleaseKind].ru||
      r["state"]!==(r["scheduledAt"]>observed?"UPCOMING":"RECENTLY_SCHEDULED"))
      return null;
    used.add(String(r["id"]));
  }
  if(x["state"]==="READY"&&x["releases"].length===0||
     x["state"]==="EMPTY"&&x["releases"].length!==0)return null;
  return raw as EyeMacroCalendar;
}
