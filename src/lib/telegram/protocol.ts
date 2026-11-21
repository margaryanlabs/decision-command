import {createHash, randomBytes, timingSafeEqual} from "node:crypto";

export const SITE = "https://vetointelligence.com";
export const BOT = "vetointelligence_bot";
export const APP = `https://t.me/${BOT}?startapp`;
export const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const categories = ["market-briefing","market-intelligence","helix-research","quantitative","risk","macro","product","academy","weekly"] as const;
export const levels = ["critical","important","informational"] as const;
export const commands = ["start","app","status","portfolio","positions","decisions","risk","alerts","report","account","help","paysupport"] as const;
export type Language = "en" | "ru";
export type Importance = typeof levels[number];
export type Event = {category:string; importance:Importance; instrument:string; source:string; strategy:string; mode:"Paper"|"Live"|"Observation"; reason:string; status:string; when:string};
const codes = /^[A-Za-z0-9@:_./ -]{1,96}$/;
export const language = (v: unknown):Language => String(v).toLowerCase().startsWith("ru") ? "ru" : "en";
export function object(v: unknown):Record<string,unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string,unknown> : {};
}
export function text(v: unknown,max=160):string {
  return typeof v === "string" ? v.trim().slice(0,max) : "";
}
export function id(v: unknown):number | null {
  return typeof v==="number" && Number.isSafeInteger(v) && v>0 ? v : null;
}
export function digest(v:string){ return createHash("sha256").update(v).digest("hex"); }
export const secret = () => randomBytes(32).toString("base64url");
export function equal(a:string,b:string) {
  const x=Buffer.from(a),y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}
export function html(v:unknown){
  return String(v).replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c] ?? c));
}
export function parseEvent(raw:unknown):Event|null {
  const p=object(raw);
  if (![p["category"],p["instrument"],p["source"],p["strategy"],p["reason"],p["status"]].every(x=>typeof x==="string"&&codes.test(x)) ||
      !levels.includes(p["importance"] as Importance) || !["Paper","Live","Observation"].includes(String(p["mode"])) ||
      typeof p["when"]!=="string" || !Number.isFinite(Date.parse(p["when"])) ||
      Date.parse(p["when"])>Date.now()+30_000) return null;
  return p as Event;
}
export function preferences(raw:unknown) {
  const p=object(raw), q=object(p["quiet"]);
  const timezone=text(p["timezone"],64)||"UTC";
  try { new Intl.DateTimeFormat("en",{timeZone:timezone}); } catch { return null; }
  const hhmm=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const quiet = p["quiet"]==null ? null : {start:text(q["start"]),end:text(q["end"])};
  if (quiet && (!hhmm.test(quiet.start)||!hhmm.test(quiet.end)||quiet.start===quiet.end)) return null;
  const filters=(name:string)=>Array.isArray(p[name]) ?
    [...new Set((p[name] as unknown[]).slice(0,25).map(v=>text(v,96)).filter(v=>codes.test(v)))]:[];
  return {enabled:p["enabled"]===true,critical:p["critical"]!==false,important:p["important"]!==false,
    informational:p["informational"]===true,daily:p["daily"]===true,weekly:p["weekly"]===true,timezone,quiet,instruments:filters("instruments"),
    venues:filters("venues"),strategies:filters("strategies"),events:filters("events")};
}
export function notificationDecision(e:Event,raw:unknown,at=new Date()):"send"|"skip"|"defer" {
  const p=preferences(raw);
  if(!p?.enabled || !p[e.importance]) return "skip";
  if([[p.instruments,e.instrument],[p.venues,e.source],[p.strategies,e.strategy],[p.events,e.category]].some(
    ([xs,value])=>Array.isArray(xs)&&xs.length>0&&!xs.includes(value as string))) return "skip";
  if (!p.quiet || e.importance==="critical") return "send";
  const clock=new Intl.DateTimeFormat("en-GB",{timeZone:p.timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(at);
  const {start,end}=p.quiet;
  return (start<end ? clock>=start&&clock<end : clock>=start||clock<end)?"defer":"send";
}
export function eventMessage(e:Event,lang:Language) {
  const ru=lang==="ru";
  return [
    `<b>${html(e.mode)} · ${html(e.instrument)} · ${html(e.category.replaceAll("_"," "))}</b>`,
    `${ru?"Статус":"Status"} · ${html(e.status)}`,
    `${ru?"Причина":"Reason"} · ${html(e.reason)}`,
    `${ru?"Важность":"Importance"} · ${html(e.importance)}`,
    `${html(e.source)} · ${new Date(e.when).toISOString()}`,
    ru?"Откройте детали события в VETO.":"Open the event details in VETO.",
  ].join("\n");
}
