import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shouldPanPrice,visibleClosedCandles,embeddedPlotAvailable,pricePanIntent,mobileHighlightEligible,nativePlotHeight,pinchBaselineReady,admitChartPointer,panSampleActive,sameGestureGeometry,mobileManualRangeAllowed,mobileSafePriceRange,mobileMinimumVisible,chartInspectorEscape} from './chart-recovery.ts';
test('horizontal and near-horizontal swipes preserve AutoScale',()=>{assert.equal(shouldPanPrice(100,12,false),false);assert.equal(shouldPanPrice(20,20,false),false);assert.equal(shouldPanPrice(3,8,false),false)});
test('deliberate vertical motion and manual panning remain available',()=>{assert.equal(shouldPanPrice(8,30,false),true);assert.equal(shouldPanPrice(100,12,true),true);assert.equal(shouldPanPrice(0,2,true),false);assert.equal(shouldPanPrice(NaN,30,false),false)});
test('mismatched manual scale reports no visible candles without changing data',()=>{const rows=[{low:59500,high:60500},{low:60200,high:61200}];assert.equal(visibleClosedCandles(rows,38000,43000),0);assert.equal(visibleClosedCandles(rows,59000,62000),2);assert.equal(visibleClosedCandles(rows,60500,60800),2);assert.equal(visibleClosedCandles(rows,62000,59000),0)});
test('embedded height is scroll invariant and follows actual container resizing',()=>{const a=embeddedPlotAvailable(660,56,200,0,48,36,12);assert.equal(a,412);assert.equal(embeddedPlotAvailable(660,56,160,40,48,36,12),a);assert.equal(embeddedPlotAvailable(730,56,200,0,48,36,12),a+70);assert.equal(embeddedPlotAvailable(660,56,200,0,0,36,12),a+48)});

test('horizontal-first thumb swipe cannot detach AutoScale later in the same gesture',()=>{
 const locked=pricePanIntent(null,20,4,false);
 assert.equal(locked,false);
 assert.equal(pricePanIntent(locked,25,45,false),false);
 assert.equal(pricePanIntent(locked,0,90,true),false);
});
test('vertical-first gesture keeps price pan when direction drifts or returns to origin',()=>{
 const locked=pricePanIntent(null,4,20,false);
 assert.equal(locked,true);
 assert.equal(pricePanIntent(locked,50,20,false),true);
 assert.equal(pricePanIntent(locked,0,0,false),true);
});
test('intent waits for decisive motion and resets with a new gesture',()=>{
 assert.equal(pricePanIntent(null,3,8,false),null);
 assert.equal(pricePanIntent(null,NaN,20,false),null);
 assert.equal(pricePanIntent(null,10,10,false),false);
 assert.equal(pricePanIntent(null,0,20,false),true);
 assert.equal(pricePanIntent(null,20,1,true),true);
});

test('highlight follows visible geometry rather than reference price',()=>{
 const visible=new Set(['line','zone']);
 const roles=new Map([['line','primary'],['zone','secondary'],['off','primary']]);
 // Geometry, not the numeric price-label map, owns eligibility.
 assert.equal(mobileHighlightEligible({id:'line',kind:'trendline',price:200},visible,roles),true);
 assert.equal(mobileHighlightEligible({id:'zone',kind:'support_zone',price:105},visible,roles),true);
 assert.equal(mobileHighlightEligible({id:'off',kind:'trendline',price:100},visible,roles),false);
});
test('hidden geometry and duplicate zones do not consume highlight slots',()=>{
 const visible=new Set(['first','duplicate','hidden','unknown']);
 const roles=new Map([['first','primary'],['duplicate','hidden'],['hidden','hidden']]);
 const eligible=id=>mobileHighlightEligible({id,kind:'support_zone',price:100},visible,roles);
 assert.equal(eligible('first'),true);
 for(const id of ['duplicate','hidden','unknown'])assert.equal(eligible(id),false);
});

test('native plot consumes remaining pane height, including focus and one visible pane',()=>{
 assert.equal(nativePlotHeight(520,1),520);
 assert.equal(nativePlotHeight(390,1,34),356);
 assert.equal(nativePlotHeight(132,1,20),180);
});
test('two-row grid uses stable shared height, measured chrome and gap',()=>{
 assert.equal(nativePlotHeight(620,2,40,8),266);
 assert.equal(nativePlotHeight(620,1,40,8),580);
 assert.equal(nativePlotHeight(0,1),null);
 assert.equal(nativePlotHeight(500,4),null);
 assert.equal(nativePlotHeight(NaN,1),null);
 assert.equal(nativePlotHeight(500,2,-1),null);
});

test('close touch landing waits for a usable pinch axis without freezing',()=>{
 for(const pair of [[0,0],[8,8],[11,11],[NaN,50],[50,Infinity]])assert.equal(pinchBaselineReady(...pair),false);
 for(const pair of [[12,0],[0,12],[12,12],[-20,5]])assert.equal(pinchBaselineReady(...pair),true);
});
test('residual pinch finger cannot establish a replacement baseline',()=>{
 assert.equal(admitChartPointer(0,false),true);
 assert.equal(admitChartPointer(1,false),true);
 assert.equal(admitChartPointer(1,true),false);
 assert.equal(admitChartPointer(2,true),false);
 assert.equal(admitChartPointer(0,true),true);
 assert.equal(admitChartPointer(-1,false),false);
});


test('admitted time pan follows reversal through the original position',()=>{
 let active=false;
 for(const [delta,expected] of [[1,false],[2,false],[3,true],[30,true],[2,true],[0,true],[-1,true]]){
  active=panSampleActive(active,delta);assert.equal(active,expected);
 }
 assert.equal(panSampleActive(true,NaN),false);
 assert.equal(panSampleActive(false,0),false);
});


test('fold, rotation, pane resize and scroll invalidate stale gesture geometry',()=>{
 const base={left:12,top:80,width:366,height:520,viewWidth:366,viewHeight:520};
 assert.equal(sameGestureGeometry(base,{...base,left:12.5,top:81,width:367}),true);
 for(const patch of [{width:720},{height:240},{left:380},{top:30},{viewWidth:720},{viewHeight:240}])assert.equal(sameGestureGeometry(base,{...base,...patch}),false);
});
test('unmeasured, non-finite and cumulative drift geometry cannot admit a sample',()=>{
 const base={left:12,top:80,width:366,height:520,viewWidth:366,viewHeight:520};
 for(const patch of [{width:0},{height:-1},{left:NaN},{viewHeight:Infinity},{viewWidth:0},{top:83}]){
  assert.equal(sameGestureGeometry(base,{...base,...patch}),false);
  assert.equal(sameGestureGeometry({...base,...patch},base),false);
 }
 assert.equal(sameGestureGeometry({...base,width:0},{...base,width:0}),false);
});

import {chartVisualPriority} from '../.global-source/src/domain/chart-visual-priority.ts';
const zone=(id,kind,score,inView=true)=>({id,kind,state:'ACTIVE',price:100,score,inView});
test('Global zone policy keeps opposite sides, hides same-kind duplicates and preserves one axis label',()=>{
 const support=zone('support','support_zone',90), resistance=zone('resistance','resistance_zone',80),duplicate=zone('duplicate','support_zone',70);
 const rows=[support,resistance,duplicate];
 const visible=new Set(rows.map(x=>x.id));
 const {roles,zones}=chartVisualPriority(rows,null,'dense');
 assert.equal(zones.get(100),'support');assert.equal(zones.size,1);
 assert.equal(roles.get('duplicate'),'hidden');
 assert.equal(mobileHighlightEligible(support,visible,roles),true);
 assert.equal(mobileHighlightEligible(resistance,visible,roles),true);
 assert.equal(mobileHighlightEligible(duplicate,visible,roles),false);
 const selected=chartVisualPriority(rows,'duplicate','dense');
 assert.equal(selected.zones.get(100),'duplicate');assert.equal(selected.roles.get('support'),'hidden');
 assert.equal(mobileHighlightEligible(duplicate,visible,selected.roles),true);
 assert.equal(mobileHighlightEligible(resistance,visible,selected.roles),true);
});
test('selected offscreen geometry is not promoted into mobile Smart Highlight',()=>{
 const off=zone('off','resistance_zone',90,false);
 const {roles}=chartVisualPriority([off],'off','detail');
 assert.equal(mobileHighlightEligible(off,new Set(),roles),false);
 assert.equal(mobileHighlightEligible(off,new Set(['off']),new Map([['off','unexpected']])),false);
});

test('owner Fold screenshot: negative scale and fully offscreen manual ranges recover to positive visible candles',()=>{
 const rows=[{low:51000,high:53000},{low:53000,high:55000}],auto={low:50000,high:56000};
 for(const bad of [{low:-30000,high:-20000},{low:1,high:20000},{low:70000,high:80000},{low:-10,high:56000},{low:NaN,high:56000}]){assert.equal(mobileManualRangeAllowed(bad,rows),false);assert.deepEqual(mobileSafePriceRange(auto,bad,rows),auto);}
 const good={low:52000,high:54000};assert.equal(mobileSafePriceRange(auto,good,rows),good);
 const wide=mobileSafePriceRange({low:-50000,high:150000},null,rows);assert.ok(wide.low>0&&visibleClosedCandles(rows,wide.low,wide.high)>0);
 assert.ok(visibleClosedCandles(rows,...Object.values(mobileSafePriceRange({low:60000,high:62000},null,rows)))>0);
});

test('Mobile plot budget cannot grow beyond container during fold or overscroll',()=>{assert.equal(embeddedPlotAvailable(500,56,0,0,0,0,0),492);assert.equal(embeddedPlotAvailable(500,56,800,0,0,0,0),0);assert.equal(embeddedPlotAvailable(500,56,100,-1,0,0,0),0);assert.equal(embeddedPlotAvailable(NaN,56,100,0,0,0,0),0)});
test('Global priority denies duplicate identity, invalid prices and offscreen selection',()=>{const selected=zone('off','support_zone',100,false);const rows=[selected,zone('valid','support_zone',90),zone('duplicate','support_zone',95),zone('duplicate','resistance_zone',99),{...zone('negative','support_zone',99),price:-1}];const result=chartVisualPriority(rows,'off','dense');for(const id of ['off','duplicate','negative'])assert.equal(result.roles.get(id),'hidden');assert.equal(result.roles.get('valid'),'primary')});

test('candle inspector owns unmodified Escape only; IME, other controls and repeat are not intercepted',()=>{assert.equal(chartInspectorEscape({key:'Escape'}),true);for(const patch of [{key:'Enter'},{defaultPrevented:true},{isComposing:true},{repeat:true},{altKey:true},{ctrlKey:true},{metaKey:true},{shiftKey:true}])assert.equal(chartInspectorEscape({key:'Escape',...patch}),false)});

test('owner video 46–50s: manual scale may not leave only isolated candles visible',()=>{const rows=Array.from({length:40},(_,i)=>({low:100+i,high:101+i}));const auto={low:95,high:145};assert.equal(mobileMinimumVisible(rows),10);assert.equal(mobileManualRangeAllowed({low:100,high:101},rows),false);assert.deepEqual(mobileSafePriceRange(auto,{low:100,high:101},rows),auto);assert.equal(mobileManualRangeAllowed({low:106,high:120},rows),true)});
test('automatic scale fits the closed history even after a narrow legacy zoom',()=>{const rows=[{low:100,high:101},{low:110,high:111},{low:120,high:121}];const fit=mobileSafePriceRange({low:109,high:112},null,rows);assert.ok(fit.low<=100&&fit.high>=121);assert.equal(visibleClosedCandles(rows,fit.low,fit.high),3);assert.equal(mobileMinimumVisible(rows.slice(0,2)),2);assert.equal(mobileManualRangeAllowed({low:100,high:101},rows.slice(0,2)),false)});
