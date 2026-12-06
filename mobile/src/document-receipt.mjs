// Private receipt contract only. No upload, persistence, model invocation or public dialogue capability.
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const hash=v=>typeof v==='string'&&v.length===64&&/^[a-f0-9]+$/.test(v);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const base=['version','kind','sha256','bytes','source','verification','archive_state','authorizes_trade','state','facts','forecast'];
const units=Object.freeze({REVENUE:'USD',NET_INCOME:'USD',FREE_CASH_FLOW:'USD',DILUTED_EPS:'USD_PER_SHARE',CLOSE:'USD',RETURN:'PERCENT'});
const decimal=v=>typeof v==='string'&&/^-?(?:0|[1-9][0-9]{0,15})(?:\.[0-9]{1,8})?(?![\s\S])/.test(v);
function date(v){
 if(typeof v!=='string'||v.length!==10||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v))return false;
 const [y,m,d]=v.split('-').map(Number);
 const days=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
 return y>=1&&m>=1&&m<=12&&d>=1&&d<=days[m-1];
}
// expected must come from the current consented file's locally computed digest and length,
// not from the receipt. Matching a digest binds the receipt to a file, not to verified facts.
export function decodeDocumentReceipt(raw,expected){
 if(!exact(expected,['type','sha256','bytes'])||!hash(expected.sha256)||!['text/csv','image/png'].includes(expected.type))return null;
 const png=expected.type==='image/png';
 if(!integer(expected.bytes,png?45:1,png?8*1024*1024:64*1024))return null;
 if(!exact(raw,[...base,...(png?['width','height','pixels_decoded','inflated_bytes','channels','content_analyzed']:['instrument'])]))return null;
 if(raw.sha256!==expected.sha256||raw.bytes!==expected.bytes||raw.source!=='USER_SUPPLIED'||raw.verification!=='UNVERIFIED_CONTENT'||raw.archive_state!=='NOT_PERSISTED'||raw.authorizes_trade!==false||raw.forecast!==null||!Array.isArray(raw.facts))return null;
 const safe={kind:raw.kind,sha256:raw.sha256,bytes:raw.bytes,source:'USER_SUPPLIED',verification:'UNVERIFIED_CONTENT',archive_state:'NOT_PERSISTED',authorizes_trade:false,canInvoke:false,state:raw.state};
 if(png){
  if(raw.version!=='png-scanline-validation-v1'||raw.kind!=='PNG'||raw.state!=='SCANLINES_VALIDATED'||raw.facts.length!==0||raw.pixels_decoded!==false||raw.content_analyzed!==false||!integer(raw.width,1,4096)||!integer(raw.height,1,4096)||raw.width*raw.height>12000000||![3,4].includes(raw.channels)||raw.inflated_bytes!==(1+raw.width*raw.channels)*raw.height)return null;
  return {...safe,width:raw.width,height:raw.height,content_analyzed:false,observations:[]};
 }
 if(raw.version!=='document-intake-v1'||raw.kind!=='FINANCIAL_CSV'||raw.state!=='EXTRACTED_UNVERIFIED'||raw.instrument!==null||raw.facts.length<1||raw.facts.length>128)return null;
 const seen=new Set(),observations=[];
 for(const [i,f] of raw.facts.entries()){
  if(!exact(f,['metric','value_decimal','unit','period_end','source_row'])||typeof f.metric!=='string'||!Object.hasOwn(units,f.metric)||units[f.metric]!==f.unit||!decimal(f.value_decimal)||!date(f.period_end)||f.source_row!==i+2)return null;
  if(f.metric==='CLOSE'&&(f.value_decimal.startsWith('-')||!/[1-9]/.test(f.value_decimal)))return null;
  const key=f.metric+':'+f.period_end;
  if(seen.has(key))return null;
  seen.add(key);
  observations.push({metric:f.metric,value_decimal:f.value_decimal,unit:f.unit,period_end:f.period_end,source_row:f.source_row});
 }
 return {...safe,instrument:null,observations};
}
