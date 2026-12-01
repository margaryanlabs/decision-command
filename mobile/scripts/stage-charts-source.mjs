// Reuse the exact reviewed chart source from the same repository, not a second engine.
import {execFileSync} from 'node:child_process';
import {mkdirSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const sha='6c9e3d3665e25968b3d7259a1e8e38e7c5195022';
const root=execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();
const dir=fileURLToPath(new URL('../.release-source/',import.meta.url));
const git=(args,opts={})=>execFileSync('git',['-C',root,...args],opts);
try{git(['cat-file','-e',sha+'^{commit}'],{stdio:'ignore'})}catch{git(['fetch','--no-tags','origin',sha],{stdio:'inherit'})}
if(git(['rev-parse',sha+'^{commit}'],{encoding:'utf8'}).trim()!==sha)throw Error('CHART_SOURCE_MISMATCH');
rmSync(dir,{recursive:true,force:true});mkdirSync(dir,{recursive:true});
const archive=git(['archive','--format=tar',sha,'src'],{maxBuffer:256*1024*1024});
execFileSync('tar',['-xf','-','-C',dir],{input:archive,maxBuffer:256*1024*1024});
const path=join(dir,'src/components/charts/veto-charts-experience.tsx');
let code=readFileSync(path,'utf8');
function replace(from,to){if(!code.includes(from))throw Error('CHART_ADAPTER_SOURCE_DRIFT');code=code.replace(from,to)}
replace('export function VetoChartsExperience() {','export function VetoChartsExperience({mobileEmbedded=false,mobileMarket=null}:{mobileEmbedded?:boolean;mobileMarket?:string|null}={}) {');
replace('const professionalPreview = productionProfessional || reviewOptions.professional;','const professionalPreview = mobileEmbedded || productionProfessional || reviewOptions.professional;');
replace('const designRecovery = professionalPreview && (productionProfessional || designQuery.get("design") !== "legacy");','const designRecovery = professionalPreview && (mobileEmbedded || productionProfessional || designQuery.get("design") !== "legacy");');
replace('const binanceDataApproved = true;','const binanceDataApproved = !mobileEmbedded;');
replace('const memberExperienceEnabled = standaloneReview ||\n    import.meta.env["VITE_VETO_CHARTS_MEMBER_EXPERIENCE"] === "true";','const memberExperienceEnabled = !mobileEmbedded && (standaloneReview ||\n    import.meta.env["VITE_VETO_CHARTS_MEMBER_EXPERIENCE"] === "true");');
replace('typeof window!=="undefined"\n      ? readRequestedChartMarket(window.location.search) : null);','mobileEmbedded ? (mobileMarket && isChartMarketCoin(mobileMarket) ? mobileMarket : null) : typeof window!=="undefined"\n      ? readRequestedChartMarket(window.location.search) : null);');
// Exact selection stays subject to the existing exchange-catalog verification.
replace('  // Timeframe only accompanies a separately verified market identity.','  useEffect(()=>{if(mobileEmbedded&&mobileMarket&&isChartMarketCoin(mobileMarket))setRequestedSavedMarket(mobileMarket)},[mobileEmbedded,mobileMarket]);\n  // Timeframe only accompanies a separately verified market identity.');
writeFileSync(path,code);
console.log('MOBILE_CHART_SOURCE',sha,'existing full React component, restricted preview adapter');
