/**
 * Academy Discovery 012: local, auditable (NOT tamper-proof) hypothesis log.
 *
 * SHA-256 confirms internal self-consistency only. A user can rewrite a
 * browser-local file and all its hashes. Do NOT claim preregistration authority,
 * unseen holdout, exchange authenticity, external timestamps or production
 * model promotion. No trading/account/network capability is provided here.
 */
import type {CsvSeries} from "../domain/education/research-lab.ts";
import {
  DISCOVERY_PROTOCOL,discoveryCore,
  type DiscoveryResult,
} from "../domain/education/discovery-bench.ts";

export const REGISTRY_KEY="veto.academy.discovery.hypotheses.v1";
export const REGISTRY_CAP=150;
export const REGISTRY_VERSION=1 as const;
export type EvaluationStatus=
  |"LOCAL_PREREGISTERED_UNVERIFIED"
  |"EXPLORATORY_REUSE_OR_POSTHOC"
  |"UNREGISTERED"
  |"DATASET_MISMATCH";
export type Registration={
  id:string;
  title:string;
  nullHypothesis:string;
  falsification:string;
  sourceDigest:string;
  claimedSource:string;
  protocol:typeof DISCOVERY_PROTOCOL.id;
  postHoc:boolean;
  createdAt:string;
};
export type Evaluation={
  registrationId:string|null;
  sourceDigest:string;
  dataLabel:string;
  reviewedAt:string;
  status:EvaluationStatus;
  sourceKind:CsvSeries["kind"];
  findings:ReturnType<typeof discoveryCore>;
};
export type RegistryEvent={
  seq:number;
  kind:"REGISTER"|"EVALUATE";
  previousHash:string;
  value:Registration|Evaluation;
  sha256:string;
};
export type DiscoveryRegistry={
  version:typeof REGISTRY_VERSION;
  events:RegistryEvent[];
};
export function emptyDiscoveryRegistry():DiscoveryRegistry{
  return {version:REGISTRY_VERSION,events:[]};
}
const text=(v:string,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
function assertTime(v:string){
  if(typeof v!=="string"||!/^\d{4}-\d\d-\d\dT/.test(v)||!Number.isFinite(Date.parse(v)))
    throw new Error("Invalid local registry time");
}
function assertSha(v:unknown):asserts v is string{
  if(typeof v!=="string"||!/^[0-9a-f]{64}$/.test(v))
    throw new Error("Invalid registry SHA-256");
}
async function sha256(value:unknown):Promise<string>{
  if(!globalThis.crypto?.subtle)throw new Error("SHA-256 is unavailable in this browser");
  const payload=new TextEncoder().encode(JSON.stringify(value));
  const bytes=await globalThis.crypto.subtle.digest("SHA-256",payload);
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");
}
export async function datasetDigest(series:CsvSeries):Promise<string>{
  if(!series||!Array.isArray(series.rows)||series.rows.length<200||series.rows.length>5000)
    throw new Error("Dataset requires 200–5000 observations");
  const rows=series.rows;
  for(const row of rows){
    if(!row||!Number.isSafeInteger(row.time)||row.time<0||!Number.isFinite(row.close)||row.close<=0)
      throw new Error("Invalid dataset observation");
  }
  // Source label intentionally excluded: same price series = same local reuse,
  // even if reimported with a renamed filename or claimed exchange label.
  return sha256(rows.map(r=>[r.time,r.close]));
}
function assertRegistration(value:unknown):asserts value is Registration{
  if(!value||typeof value!=="object")throw new Error("Invalid registration");
  const v=value as Partial<Registration>;
  if(typeof v.id!=="string"||!/^H-[a-zA-Z0-9-]{8,80}$/.test(v.id)||
    typeof v.title!=="string"||!v.title.trim()||v.title.length>130||
    typeof v.nullHypothesis!=="string"||!v.nullHypothesis.trim()||v.nullHypothesis.length>500||
    typeof v.falsification!=="string"||!v.falsification.trim()||v.falsification.length>500||
    typeof v.claimedSource!=="string"||v.claimedSource.length>110||
    v.protocol!==DISCOVERY_PROTOCOL.id||typeof v.postHoc!=="boolean")
    throw new Error("Invalid hypothesis fields");
  assertSha(v.sourceDigest);
  assertTime(v.createdAt!);
}
function assertEvaluation(value:unknown):asserts value is Evaluation{
  if(!value||typeof value!=="object")throw new Error("Invalid evaluation");
  const v=value as Partial<Evaluation>;
  if(v.registrationId!==null&&
      (typeof v.registrationId!=="string"||!/^H-[a-zA-Z0-9-]{8,80}$/.test(v.registrationId)))
    throw new Error("Invalid hypothesis binding");
  if(!["LOCAL_PREREGISTERED_UNVERIFIED","EXPLORATORY_REUSE_OR_POSTHOC",
    "UNREGISTERED","DATASET_MISMATCH"].includes(String(v.status))||
    !["synthetic","uploaded","venue"].includes(String(v.sourceKind))||
    typeof v.dataLabel!=="string"||v.dataLabel.length>110||
    !v.findings||typeof v.findings!=="object"||
    v.findings.protocolId!==DISCOVERY_PROTOCOL.id||
    v.findings.canTrade!==false||
    v.findings.validation!=="NOT_STATISTICALLY_VALIDATED"||
    v.findings.humanReviewRequired!==true)
    throw new Error("Invalid evaluation or governance");
  assertTime(v.reviewedAt!);
  assertSha(v.sourceDigest);
}
export async function validateDiscoveryRegistry(input:unknown):Promise<DiscoveryRegistry>{
  if(!input||typeof input!=="object")throw new Error("Invalid local registry");
  const d=input as Partial<DiscoveryRegistry>;
  if(d.version!==REGISTRY_VERSION||!Array.isArray(d.events)||d.events.length>REGISTRY_CAP)
    throw new Error("Unsupported or overfull registry");
  let previous="GENESIS";
  const registered=new Map<string,Registration>();
  const checked:RegistryEvent[]=[];
  for(let i=0;i<d.events.length;i++){
    const item=d.events[i]!;
    if(!item||typeof item!=="object"||item.seq!==i+1||
      item.previousHash!==previous||!["REGISTER","EVALUATE"].includes(item.kind))
      throw new Error("Broken registry event chain");
    assertSha(item.sha256);
    if(item.kind==="REGISTER"){
      assertRegistration(item.value);
      const v=item.value as Registration;
      if(registered.has(v.id))throw new Error("Duplicate hypothesis identifier");
      registered.set(v.id,v);
    }else{
      assertEvaluation(item.value);
      const v=item.value as Evaluation;
      if(v.registrationId!==null&&!registered.has(v.registrationId))
        throw new Error("Evaluation has no earlier registered hypothesis");
    }
    const expected=await sha256({seq:item.seq,kind:item.kind,previousHash:item.previousHash,value:item.value});
    if(expected!==item.sha256)throw new Error("Local registry SHA-256 mismatch");
    checked.push(item);
    previous=item.sha256;
  }
  return {version:REGISTRY_VERSION,events:checked};
}
async function append(
  input:DiscoveryRegistry,kind:RegistryEvent["kind"],value:RegistryEvent["value"]
){
  const doc=await validateDiscoveryRegistry(input);
  if(doc.events.length>=REGISTRY_CAP)throw new Error("Registry full: export before starting another local archive");
  const seq=doc.events.length+1,previousHash=doc.events.at(-1)?.sha256??"GENESIS";
  const sha=await sha256({seq,kind,previousHash,value});
  const appended={version:REGISTRY_VERSION,events:[...doc.events,{seq,kind,previousHash,value,sha256:sha}]} satisfies DiscoveryRegistry;
  // Crucial: verify the NEW event as well as the existing chain, including
  // duplicate identifiers. Otherwise a duplicate could be stored once.
  return validateDiscoveryRegistry(appended);
}
export async function addDiscoveryRegistration(
  registry:DiscoveryRegistry,
  args:{id:string;title:string;nullHypothesis:string;falsification:string;
       series:CsvSeries;postHoc:boolean;createdAt:string},
):Promise<DiscoveryRegistry>{
  const prior=await validateDiscoveryRegistry(registry);
  const sourceDigest=await datasetDigest(args.series);
  // A fresh page reload does not re-create a blind holdout once this browser's
  // ledger has recorded examination of the same time/price sequence.
  const previouslyExamined=prior.events.some(e=>e.kind==="EVALUATE"&&
    (e.value as Evaluation).sourceDigest===sourceDigest);
  const value:Registration={
    id:args.id,title:text(args.title,130),nullHypothesis:text(args.nullHypothesis,500),
    falsification:text(args.falsification,500),
    sourceDigest,
    claimedSource:text(args.series.label,110),
    protocol:DISCOVERY_PROTOCOL.id,
    postHoc:args.postHoc||previouslyExamined,
    createdAt:args.createdAt,
  };
  assertRegistration(value);
  return append(prior,"REGISTER",value);
}
export async function addDiscoveryEvaluation(
  registry:DiscoveryRegistry,args:{
    result:DiscoveryResult;series:CsvSeries;
    registrationId:string|null;reviewedAt:string;examinedBefore:boolean;
  }
):Promise<DiscoveryRegistry>{
  const doc=await validateDiscoveryRegistry(registry);
  const digest=await datasetDigest(args.series);
  const selected=doc.events.find(e=>e.kind==="REGISTER"&&(e.value as Registration).id===args.registrationId);
  if(args.registrationId&&!selected)throw new Error("Unknown hypothesis identifier");
  const entry=selected?.value as Registration|undefined;
  const seenSameDataset=doc.events.some(e=>
    e.kind==="EVALUATE"&&(e.value as Evaluation).sourceDigest===digest);
  let status:EvaluationStatus="UNREGISTERED";
  if(entry){
    if(entry.sourceDigest!==digest)status="DATASET_MISMATCH";
    else if(entry.postHoc||seenSameDataset||args.examinedBefore)status="EXPLORATORY_REUSE_OR_POSTHOC";
    else status="LOCAL_PREREGISTERED_UNVERIFIED";
  }
  if(args.result.protocolId!==DISCOVERY_PROTOCOL.id||
    args.result.sourceKind!==args.series.kind||
    args.result.observationCount!==args.series.rows.length||
    args.result.validation!=="NOT_STATISTICALLY_VALIDATED"||
    args.result.canTrade!==false)
    throw new Error("Result/source/protocol binding failed");
  const value:Evaluation={
    registrationId:entry?.id??null,
    sourceDigest:digest,dataLabel:text(args.series.label,110),
    reviewedAt:args.reviewedAt,
    status,sourceKind:args.series.kind,findings:discoveryCore(args.result),
  };
  assertEvaluation(value);
  return append(doc,"EVALUATE",value);
}
export function summarizeRegistry(registry:DiscoveryRegistry){
  const registrations=registry.events.filter(e=>e.kind==="REGISTER").map(e=>e.value as Registration);
  const evaluations=registry.events.filter(e=>e.kind==="EVALUATE").map(e=>e.value as Evaluation);
  const negative=evaluations.filter(e=>e.findings.verdict==="NO_IMPROVEMENT").length;
  return {registrations,evaluations,negative,positive:evaluations.filter(e=>e.findings.verdict==="IMPROVEMENT_OBSERVED_UNVERIFIED").length};
}
