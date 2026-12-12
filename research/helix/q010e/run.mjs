// Q010E: offline replay of a single-symbol, single-session JSONL event tape.
// Expected records: {kind:"snapshot"|"depth"|"aggTrade"|"disconnect"|"resync", symbol, session:string, receivedAt:number, data:object}.
import {readFileSync,statSync} from "node:fs";
import {replaySession,describeFusion} from "./replay.mjs";
const [symbol,path]=process.argv.slice(2);
if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!path)throw Error("Usage: node research/helix/q010e/run.mjs BTCUSDT tape.jsonl");
if(statSync(path).size>64*1024*1024)throw Error("FILE_LIMIT");
const lines=readFileSync(path,"utf8").split(/\r?\n/).filter(l=>l.trim());
if(lines.length>20000)throw Error("RECORD_LIMIT");
const result=replaySession(lines.map(l=>JSON.parse(l)),symbol);
console.log(JSON.stringify({classification:"OFFLINE_REPLAY_ONLY",result,description:describeFusion(result)},null,2));
if(result.status==="REJECTED")process.exitCode=2;
