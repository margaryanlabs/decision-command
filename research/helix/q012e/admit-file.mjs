import {createHash} from "node:crypto";
import {readBoundedFile} from "./bounded-file.mjs";
import {createObservation} from "../q010f/observation.mjs";
import {study} from "../q012d/alpha.mjs";
import {admit} from "./selector.mjs";
export function admitFile(path){
 const raw=readBoundedFile(path,64*1024*1024);
 if(!raw||raw.some(b=>b>127))return {ok:false,reason:"INVALID_RAW_BYTES"};
 const metadata=readBoundedFile(path+".manifest.json",8*1024*1024);
 if(!metadata)return {ok:false,reason:"INVALID_MANIFEST_BYTES"};
 let manifest;try{manifest=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(metadata));}catch{return {ok:false,reason:"INVALID_MANIFEST_JSON"};}
 return admit(raw.toString("ascii"),manifest,s=>createHash("sha256").update(s,"ascii").digest("hex"),createObservation,study);
}
