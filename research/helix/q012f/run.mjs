import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {verifyLedger} from "./ledger.mjs";
const [plan,ledger,asOf]=process.argv.slice(2);
if(!plan||!ledger||!/^\d+$/.test(asOf??""))throw Error("Usage: node run.mjs plan.json ledger.json asOfMs");
const read=p=>JSON.parse(readFileSync(p,"utf8"));
console.log(JSON.stringify(verifyLedger(read(plan),read(ledger),s=>createHash("sha256").update(s,"utf8").digest("hex"),Number(asOf)),null,2));
