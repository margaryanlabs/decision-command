import {parseVerifiedEyeMarketReport,eyeMarketNameSafe} from '../domain/eye-lite-market.ts';
import {getEyeLiteMarketReport} from './eye-lite-market.server.ts';
import {createSentinelLiquidityAcquisition,deniedSentinelLiquidity} from '../domain/veto-sentinel-liquidity-acquisition.mjs';
// Internal QA entrypoint, deliberately not mounted as an HTTP route.
const env=process.env;
const enabled=()=>['development','test'].includes(env.NODE_ENV)&&env.VETO_SENTINEL_L2_MODE==='LOCAL_QA'&&env.VETO_SENTINEL_L2_ENABLED==='true';
const acquisition=createSentinelLiquidityAcquisition({env,fetcher:(...args)=>globalThis.fetch(...args),clock:()=>Date.now()});
export async function readSentinelLiquidityQa(symbol){
 if(!enabled())return deniedSentinelLiquidity('QA_DISABLED');
 if(typeof symbol!=='string'||!eyeMarketNameSafe(symbol))return deniedSentinelLiquidity('INSTRUMENT_NOT_ADMITTED');
 try{
  const raw=await getEyeLiteMarketReport();
  if(!enabled())return deniedSentinelLiquidity('QA_DISABLED');
  const now=Date.now(),report=parseVerifiedEyeMarketReport(raw,now);
  if(!report||!report.sourceReceipt||report.upstreamStatus!=='CURRENT'||report.status==='UNAVAILABLE'||report.observedAt>now||now-report.observedAt>180000||!report.markets.some(m=>m.symbol===symbol))return deniedSentinelLiquidity('INSTRUMENT_NOT_ADMITTED');
  const result=await acquisition.read(symbol,report);
  if(!result.observation)return result;
  return {...result,eyeContext:{source:'Hyperliquid/metaAndAssetCtxs',instrumentType:'PERPETUAL',symbol,observedAt:report.observedAt,receiptSha256:report.sourceReceipt.receiptSha256,hashesVerified:false,rightsStatus:'UNREVIEWED',providerAttested:false}};
 }catch{return deniedSentinelLiquidity('EYE_CONTEXT_UNAVAILABLE');}
}
