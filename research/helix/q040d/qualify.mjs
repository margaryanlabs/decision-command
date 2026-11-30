// Q040D source qualification, no repair or trading.
export function qualify(markRecords,fundingRecords){
 const S=["BCHUSDT","DOGEUSDT","NEARUSDT"],D=86400000,F=D/3,T=Date.UTC(2023,0,1),M=Date.UTC(2023,6,1),E=Date.UTC(2024,0,1),ok=(x,m)=>{if(!x)throw Error(m)},positive=x=>typeof x==="string"&&x.trim()!==""&&Number.isFinite(Number(x))&&Number(x)>0;
 ok(markRecords.length===3&&fundingRecords.length===6,"COUNT");
 const rows=[];
 for(const symbol of S){
 const candidates=markRecords.filter(x=>x.args.symbol===symbol);ok(candidates.length===1,"MARK_IDENTITY");const a=candidates[0],bars=a.result?.structuredContent?.result;
 ok(a.args.interval==="1d"&&a.args.startTime===T&&a.args.endTime===E-1&&a.args.limit===365&&!a.error&&!a.result?.isError&&bars?.length===365,"MARK_SOURCE");
 bars.forEach((b,i)=>{ok(b.length===12&&b[0]===T+i*D&&b[6]===T+(i+1)*D-1&&b.slice(1,5).every(positive),"MARK_BAR");const [o,h,l,c]=b.slice(1,5).map(Number);ok(h>=Math.max(o,l,c)&&l<=Math.min(o,h,c),"MARK_OHLC");});
 for(const [id,start,end] of [["H1",T,M],["H2",M,E]]){
 const found=fundingRecords.filter(x=>x.symbol===symbol&&x.start===start&&x.end===end);ok(found.length===1,"FUNDING_IDENTITY");const f=found[0].funding;ok(f.length===(end-start)/F,"FUNDING_COUNT");
 let missing=0,observed=0,inside=0,maxWidth=0,sumWidth=0,outside=[],missingWithRange=0;
 f.forEach((r,i)=>{const t=r.fundingTime,n=start+i*F;ok(r.symbol===symbol&&r.rateType==="Regular"&&Number.isSafeInteger(t)&&t>=start&&t<end&&Math.abs(t-n)<=60000&&(!i||t>f[i-1].fundingTime)&&typeof r.fundingRate==="string"&&r.fundingRate.trim()!==""&&Number.isFinite(Number(r.fundingRate))&&Math.abs(Number(r.fundingRate))<=.01,"FUNDING_ROW");const b=bars[Math.floor((t-T)/D)],h=Number(b[2]),l=Number(b[3]);
 if(r.markPrice===""){missing++;missingWithRange++;const w=(h-l)/l;sumWidth+=w;maxWidth=Math.max(w,maxWidth);}else{ok(positive(r.markPrice),"MARK_VALUE");observed++;const mark=Number(r.markPrice);if(mark>=l&&mark<=h)inside++;else outside.push({t,mark,low:l,high:h});}});
 rows.push({id,symbol,funding:f.length,missing,observed,inside,outside,missingWithRange,meanRelativeWidth:missing?sumWidth/missing:null,maxRelativeWidth:missing?maxWidth:null});
 }}
 return {classification:"SAME_VENUE_MARK_RANGE_DIAGNOSTIC_ONLY",rows,rangeContainmentSupportedForObserved:rows.every(x=>x.outside.length===0),missingSettlementMarksAuthenticated:false,executionAuthorized:false};
}
