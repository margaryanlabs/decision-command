const STEP=3600000;
const obj=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const stamp=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const direction=(v:number)=>v>0?'UP':v<0?'DOWN':'FLAT';
export type Reasoning={conclusion:string;contradictions:string[];directions:string[];context:{source:string;kind:string;id:string}[]};
export function parseReasoning(input:unknown,symbol:string,evidence:string,observed:number,ingested:number,returns:readonly [number,number,number],now:number):Reasoning|null{
  const r=obj(input),s=obj(r?.['scope']),f=obj(r?.['facts']),cutoff=r?.['as_of_ms'];
  if(!r||!s||!f||!['BTCUSDT','ETHUSDT','SOLUSDT'].includes(symbol)||!id(evidence)||!stamp(observed)||observed%STEP!==0||!stamp(ingested)||!stamp(now)||!stamp(cutoff)||observed>ingested||ingested>cutoff||cutoff>now||now-observed>=2*STEP||returns.some(v=>!Number.isFinite(v))||r['version']!=='financial-reasoning-v1'||r['evidence_id']!==evidence||r['observed_ms']!==observed||s['instrument']!==symbol||s['venue']!=='binance_us'||s['market_type']!=='spot'||s['quote']!=='USDT'||s['timeframe']!=='1h'||r['decision']!=='WAIT'||r['grants_execution_authority']!==false||r['independent_directional_sources']!==1||r['evidence_sufficiency']!=='DESCRIPTIVE_ONLY'||r['probability']!==null||r['expected_value']!==null)return null;
  const [d1,d4,d24]=returns.map(direction);
  if(f['direction_1h']!==d1||f['direction_4h']!==d4||f['direction_24h']!==d24)return null;
  const contradictions:string[]=[];
  if(d4!==d24)contradictions.push('FOUR_HOUR_VS_DAILY');
  if(d1!==d24)contradictions.push('HOURLY_VS_DAILY');
  if((f['regime']==='TREND_UP'&&d24==='DOWN')||(f['regime']==='TREND_DOWN'&&d24==='UP'))contradictions.push('REGIME_VS_DAILY');
  if(JSON.stringify(r['contradictions'])!==JSON.stringify(contradictions))return null;
  const conclusion=contradictions.length?'DIRECTION_CONFLICT':d24==='FLAT'?'NO_DIRECTION':'DIRECTIONAL_OBSERVATION_ONLY';
  if(r['conclusion']!==conclusion)return null;
  const context:Reasoning['context']=[],seen=new Set<string>();
  const items=r['supplemental_context'];
  if(!Array.isArray(items)||items.length>6)return null;
  for(const item of items){
    const x=obj(item),source=x?.['source'],kind=x?.['kind'],eid=x?.['evidence_id'],available=x?.['available_ms'];
    if(!x||typeof source!=='string'||!id(eid)||!stamp(available)||available>cutoff||seen.has(source))return null;
    if(kind==='MACRO'){
      if(!['bls_cpi','ecb_fx','treasury_yields','sec_edgar'].includes(source)||available>ingested||typeof x['period']!=='string'||!/^\d{4}-\d{2}(-\d{2})?$/.test(x['period']))return null;
    }else if(kind==='CROSS_MARKET'){
      const corr=x['correlation_24h'],relative=x['relative_return_pp_24h'];
      if(!['BTCUSDT','ETHUSDT','SOLUSDT'].includes(source)||source===symbol||!id(x['anchor_evidence_id'])||x['anchor_evidence_id']===eid||available<observed||(corr!==null&&(typeof corr!=='number'||!Number.isFinite(corr)||Math.abs(corr)>1))||typeof relative!=='number'||!Number.isFinite(relative))return null;
    }else return null;
    seen.add(source);context.push({source,kind,id:eid});
  }
  return {conclusion,contradictions,directions:[String(d1),String(d4),String(d24)],context};
}
