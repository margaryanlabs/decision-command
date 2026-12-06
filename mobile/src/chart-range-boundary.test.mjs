import test from 'node:test';
import assert from 'node:assert/strict';
import {mobileSafePriceRange,mobileManualRangeAllowed,visibleClosedCandles} from './chart-recovery.ts';
const bad={low:NaN,high:Infinity};
const fit=(rows,automatic=bad)=>{
 const r=mobileSafePriceRange(automatic,null,rows);
 assert.ok(Number.isFinite(r.low)&&r.low>0&&Number.isFinite(r.high)&&r.high>r.low&&Number.isFinite(r.high-r.low));
 for(const row of rows){assert.ok(r.low<=row.low);assert.ok(r.high>=row.high)}
 assert.equal(visibleClosedCandles(rows,r.low,r.high),rows.length);
 return r;
};
test('flat smallest positive price receives a nonzero finite range',()=>{
 const x=Number.MIN_VALUE;assert.deepEqual(fit([{low:x,high:x}]),{low:x,high:x*2});
 assert.ok(fit([{low:x,high:x}],{low:0,high:x*2}).low>0);
});
test('near maximum prices cannot overflow padding',()=>{
 const x=Number.MAX_VALUE;assert.equal(fit([{low:x,high:x}]).high,x);
 assert.equal(fit([{low:x/2,high:x}]).high,x);
});
test('full positive finite domain stays representable',()=>{
 const r=fit([{low:Number.MIN_VALUE,high:Number.MAX_VALUE}]);assert.equal(r.low,Number.MIN_VALUE);assert.equal(r.high,Number.MAX_VALUE);
});
test('ordinary narrow legacy bounds recover all visible closed rows',()=>{
 const rows=[{low:100,high:101},{low:110,high:111},{low:120,high:121}];fit(rows,{low:109,high:112});
 const auto={low:95,high:125};assert.deepEqual(fit(rows,auto),auto);
 const manual={low:100,high:121};assert.equal(mobileManualRangeAllowed(manual,rows),true);assert.equal(mobileSafePriceRange(auto,manual,rows),manual);
});
test('no valid observation does not fabricate a replacement range',()=>{
 const auto={low:95,high:125};assert.equal(mobileSafePriceRange(auto,null,[]),auto);assert.equal(mobileSafePriceRange(auto,null,[{low:NaN,high:Infinity}]),auto);
});
