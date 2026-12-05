import {test} from "node:test";
import {createHash} from "node:crypto";
import {verifyResearchArchive} from "../services/veto_sentinel/evidence.mjs";
test("archive byte integrity and binding",()=>{
 const h=b=>createHash("sha256").update(b).digest("hex"),raw=Buffer.from('{"fixture":true}'),cutoff=10000;
 const e={sourceId:"fixture-oi",instrumentId:"BTC",venue:"fixture",quoteCurrency:"USD",contractSpecId:"linear",observationKind:"OI_VOLUME_WINDOW",evidenceId:"e1",revision:"1",rawDataHash:h(raw),rightsReceiptId:"rights",rights:{research:true},eventAt:9000,observedAt:9100,availableAt:9200};
 const f={sourceId:e.sourceId,instrumentId:e.instrumentId,venue:e.venue,quoteCurrency:e.quoteCurrency,observationKind:e.observationKind,evidenceId:e.evidenceId,oi:200,volume:100};
 const pack=(receipt=e,feature=f)=>Buffer.from(JSON.stringify({schema:"sentinel-normalized-archive-v1",receipt,feature}));
 const normalized=pack(),index={...e,rawSha256:h(raw),normalizedSha256:h(normalized),admittedAt:9200};
 const grant={sourceId:e.sourceId,observationKind:e.observationKind,research:true,rightsReceiptId:"rights",validFrom:8000,validUntil:11000};
 const run=(a=raw,b=normalized,c=index,d=grant,t=cutoff)=>verifyResearchArchive(a,b,c,d,t);
 const reindex=b=>({...index,normalizedSha256:h(b)});
 const bad=x=>x.state==="WITHHELD";
 const changed=pack(e,{...f,sourceId:"foreign"});
 const future=pack({...e,availableAt:9300});
 const wrongRaw=pack({...e,rawDataHash:"a".repeat(64)});
 const malformed=Buffer.from([255,254]);
 const cases=[
 ["matching bytes",run().state==="ARCHIVE_BYTES_MATCH"],
 ["no commercial or semantic claim",run().providerSemanticsVerified===false&&!run().commercialReady&&!run().tradeAuthorized],
 ["raw tamper",bad(run(Buffer.from("changed")))],
 ["normalized tamper",bad(run(raw,pack(e,{...f,oi:999})))],
 ["foreign index source",bad(run(raw,normalized,{...index,sourceId:"other"}))],
 ["wrong grant kind",bad(run(raw,normalized,index,{...grant,observationKind:"AGGRESSOR_FLOW_WINDOW"}))],
 ["expired grant",bad(run(raw,normalized,index,{...grant,validUntil:cutoff}))],
 ["future admission",bad(run(raw,normalized,index,grant,9199))],
 ["feature mismatch",bad(run(raw,changed,reindex(changed)))],
 ["availability mismatch",bad(run(raw,future,reindex(future)))],
 ["raw digest binding",bad(run(raw,wrongRaw,reindex(wrongRaw)))],
 ["malformed encoding",bad(run(raw,malformed,reindex(malformed)))],
 ["L2 refused",bad(run(raw,normalized,{...index,sourceId:"HYPERLIQUID_L2"}))],
 ["event before rights",bad(run(raw,normalized,index,{...grant,validFrom:9050}))],
 ["no grant",bad(run(raw,normalized,index,null))],
 ["nonbuffer",bad(run("raw"))],
 ["foreign index grant",bad(run(raw,normalized,{...index,rightsReceiptId:"other"}))],
 ["missing index rights",bad(run(raw,normalized,{...index,rightsReceiptId:undefined}))],
 ["foreign index event clock",bad(run(raw,normalized,{...index,eventAt:8999}))],
 ["foreign index acquisition clock",bad(run(raw,normalized,{...index,observedAt:9099}))],
 ["missing index acquisition clock",bad(run(raw,normalized,{...index,observedAt:undefined}))],
 ["index clock order",bad(run(raw,normalized,{...index,observedAt:8999}))],
 ["rewritten normalized event despite new hash",bad(run(raw,pack({...e,eventAt:8999}),reindex(pack({...e,eventAt:8999}))))],
 ["rewritten normalized acquisition despite new hash",bad(run(raw,pack({...e,observedAt:9099}),reindex(pack({...e,observedAt:9099}))))],
 ["verified values only",run().feature.oi===200]
 ];
 for(const [n,v] of cases)if(!v)throw Error(n);
});
