import assert from "node:assert/strict";
import test from "node:test";
import { valueFixedBond } from "../src/domain/education/bond-math.ts";

const standard={face:1000,years:5,couponPct:5,yieldPct:5,shockBasisPoints:100};

test("five-year five-percent bond at par when coupon equals required yield",()=>{
  const r=valueFixedBond(standard);
  assert.ok(Math.abs(r.price-1000)<1e-9);
  assert.equal(r.periods,10);
  assert.equal(r.couponPerHalfYear,25);
});

test("yield rise lowers the model price; a yield fall increases it",()=>{
  const up=valueFixedBond(standard);
  const down=valueFixedBond({...standard,shockBasisPoints:-100});
  assert.ok(up.shockedPrice<up.price);
  assert.ok(down.shockedPrice>down.price);
  assert.ok(up.priceChangePct<0);
  assert.ok(down.priceChangePct>0);
});

test("duration and convexity are positive, approximation improves on first-order estimate for small shock",()=>{
  const r=valueFixedBond({...standard,shockBasisPoints:25});
  assert.ok(r.macaulayYears>0 && r.macaulayYears<=5);
  assert.ok(r.modifiedYears>0 && r.convexity>0);
  const firstOrder=-r.modifiedYears*.0025*100;
  assert.ok(Math.abs(r.approxPct-r.priceChangePct)<Math.abs(firstOrder-r.priceChangePct));
});

test("zero coupon ten year bond discounts face value by twenty semiannual periods",()=>{
  const r=valueFixedBond({face:1000,years:10,couponPct:0,yieldPct:5,shockBasisPoints:0});
  const expected=1000/Math.pow(1+.05/2,20);
  assert.ok(Math.abs(r.price-expected)<1e-9);
  assert.ok(Math.abs(r.macaulayYears-10)<1e-9);
  assert.ok(Math.abs(r.shockedPrice-r.price)<1e-9);
});

test("lower bound of yield shock cannot create negative yield in model",()=>{
  const r=valueFixedBond({...standard,yieldPct:1,shockBasisPoints:-500});
  assert.equal(r.shockedYieldPct,0);
  assert.ok(Number.isFinite(r.price));
  assert.ok(Number.isFinite(r.shockedPrice));
});

test("invalid inputs are clamped and outputs are finite",()=>{
  const r=valueFixedBond({face:NaN,years:Infinity,couponPct:-99,yieldPct:100,shockBasisPoints:-1e6});
  assert.equal(r.face,100);
  assert.equal(r.years,1);
  assert.equal(r.couponPct,0);
  assert.equal(r.yieldPct,30);
  assert.equal(r.shockBasisPoints,-500);
  for(const key of ["price","shockedPrice","modifiedYears","convexity","priceChangePct"])assert.ok(Number.isFinite(r[key]));
});
