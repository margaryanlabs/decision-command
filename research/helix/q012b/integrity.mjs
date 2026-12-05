export function audit(manifest,read,hash){
 const symbols=["BTCUSDT","ETHUSDT","SOLUSDT"],rows=[],H=14400000;
 if(!Array.isArray(manifest.receipts)||manifest.receipts.length!==12||!Array.isArray(manifest.summary)||manifest.summary.length!==3)throw Error("invalid manifest");
 const add=(path,kind,data,embedded,expected,count)=>{const actual=Array.isArray(data)?hash(JSON.stringify(data)):null;rows.push({path,kind,count:Array.isArray(data)?data.length:null,expectedCount:count,actual,embedded,expected,ok:actual!==null&&actual===embedded&&actual===expected&&data.length===count});};
 for(const symbol of symbols){
 const ss=manifest.summary.filter(r=>r.symbol===symbol);if(ss.length!==1)throw Error("invalid symbol summary");const s=ss[0],allK=[],allF=[];
 for(let q=1;q<=4;q++){
 const rr=manifest.receipts.filter(r=>r.symbol===symbol&&r.q===q);if(rr.length!==1)throw Error("invalid quarter receipt");const r=rr[0],expectedPath=`research/helix/q004b/data/${symbol}-usdm-4h-2025-Q${q}.json`;if(r.path!==expectedPath)throw Error("unexpected path");
 const p=read(r.path),start=Date.UTC(2025,(q-1)*3,1),end=Date.UTC(2025,q*3,1);
 if(p.symbol!==symbol||p.quarter!==q||p.venue!=="BINANCE"||p.market!=="USD_M_PERPETUAL"||r.klines!==(end-start)/H||r.funding!==(end-start)/(2*H))throw Error("identity/count mismatch");
 add(r.path,"klines",p.klines.rows,p.klines.sha256,r.ksha,r.klines);add(r.path,"funding",p.funding.rows,p.funding.sha256,r.fsha,r.funding);
 const k=p.klines.rows,f=p.funding.rows;const chronology=k.every((x,i)=>x[0]===start+i*H&&x[6]===start+(i+1)*H-1)&&f.every((x,i)=>x.symbol===symbol&&Math.abs(x.fundingTime-(start+i*2*H))<=60000&&(!i||x.fundingTime>f[i-1].fundingTime));
 rows.push({path:r.path,kind:"chronology",ok:chronology});allK.push(...k);allF.push(...f);
 }
 add(symbol,"aggregate-klines",allK,s.ksha,s.ksha,s.klines);add(symbol,"aggregate-funding",allF,s.fsha,s.fsha,s.funding);
 }
 const hashes=rows.filter(r=>r.kind!=="chronology"),chronology=rows.filter(r=>r.kind==="chronology");
 return {classification:"CAPTURE_INTEGRITY_ONLY",scope:"BINANCE_USDM_2025_Q004B",hashChecks:hashes.length,hashPassed:hashes.filter(r=>r.ok).length,chronologyChecks:chronology.length,chronologyPassed:chronology.filter(r=>r.ok).length,failed:rows.filter(r=>!r.ok).length,rows,independentValidation:false,paperAuthorized:false,liveAuthorized:false};
}
