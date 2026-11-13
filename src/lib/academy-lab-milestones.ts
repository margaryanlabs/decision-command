/**
 * VETO Academy exploratory lab milestones, local-only and optional.
 * These labels mean that a visitor explored a lab; they do NOT certify
 * competency, market performance, professional status, or completion of training.
 */
export type AcademyLabLocale = "ru" | "en" | "hy";
export const ACADEMY_LAB_IDS = [
  "reality-lab", "money-lab", "bond-lab", "crypto-lab", "execution-lab",
  "strategy-lab", "monte-carlo-lab", "behavior-lab", "research-lab"
] as const;
export type AcademyLabId = (typeof ACADEMY_LAB_IDS)[number];
export const ACADEMY_LAB_MILESTONES_PREFIX = "veto-academy-lab-explored-v1-";
export const ACADEMY_LAB_UNIFIED_KEY = "veto-academy-lab-explored-v2";
const LOCALES: readonly AcademyLabLocale[] = ["ru","en","hy"];
type Store = Pick<Storage,"getItem"|"setItem">;

export function isAcademyLabId(value:unknown): value is AcademyLabId {
  return typeof value === "string" && (ACADEMY_LAB_IDS as readonly string[]).includes(value);
}
export function normalizeAcademyLabMilestones(value:unknown):AcademyLabId[] {
  if(!Array.isArray(value))return [];
  const valid = new Set(value.filter(isAcademyLabId));
  return ACADEMY_LAB_IDS.filter(id=>valid.has(id));
}
/**
 * All nine labs have the same identifiers across translations: progress belongs
 * to the learner/device, not a translation. Legacy per-language marks are
 * combined when no unified record exists. The unified record becomes canonical,
 * including if the user explicitly unmarks all labs.
 */
export function getAcademyLabMilestones(store:Store,language:AcademyLabLocale):AcademyLabId[] {
  void language; // Kept in the API for backward compatibility with existing callers.
  try {
    const current=store.getItem(ACADEMY_LAB_UNIFIED_KEY);
    if(current!==null)return normalizeAcademyLabMilestones(JSON.parse(current));
    const recovered:unknown[]=[];
    for(const locale of LOCALES){
      try {
        const legacy:unknown=JSON.parse(store.getItem(ACADEMY_LAB_MILESTONES_PREFIX+locale)??"[]");
        if(Array.isArray(legacy))recovered.push(...legacy);
      }catch{/* Skip one corrupt legacy locale, preserve others. */}
    }
    return normalizeAcademyLabMilestones(recovered);
  }catch{return [];}
}
export function saveAcademyLabMilestones(store:Store,language:AcademyLabLocale,value:readonly string[]):AcademyLabId[] {
  void language;
  const safe=normalizeAcademyLabMilestones(value);
  try{store.setItem(ACADEMY_LAB_UNIFIED_KEY,JSON.stringify(safe));}
  catch{/* Device storage can be blocked; caller keeps its in-memory state. */}
  return safe;
}
export function toggleAcademyLabMilestone(completed:readonly string[],id:string):AcademyLabId[]{
  if(!isAcademyLabId(id))return normalizeAcademyLabMilestones(completed);
  const present=normalizeAcademyLabMilestones(completed);
  return normalizeAcademyLabMilestones(
    present.includes(id)?present.filter(item=>item!==id):[...present,id]
  );
}
export function nextUnexploredAcademyLab(completed:readonly string[]):AcademyLabId|null {
  const known=new Set(normalizeAcademyLabMilestones(completed));
  return ACADEMY_LAB_IDS.find(id=>!known.has(id))??null;
}
