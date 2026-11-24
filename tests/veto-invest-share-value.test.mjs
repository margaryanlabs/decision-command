import test from 'node:test';
import assert from 'node:assert/strict';
import {shareValuation,annualMultiples} from '../src/domain/veto-invest-share-value.ts';
const facts={revenue:100e6,netIncome:20e6,operatingCashFlow:30e6,capex:5e6};
test('DCF equity bridge and millions cancel in share value',()=>{const r=shareValuation(1000,100,10,75);assert.equal(r.perShare,90);assert.ok(Math.abs(r.relativeToReference-.2)<1e-12);});
test('missing debt or shares and nonpositive equity do not imply a share price',()=>{for(const args of [[1000,null,10,75],[1000,100,0,75],[1000,1000,10,75],[1000,Infinity,10,75]])assert.equal(shareValuation(...args),null);assert.equal(shareValuation(1000,0,10,NaN).relativeToReference,null);});
test('annual multiples use full USD, not millions',()=>{assert.deepEqual(annualMultiples(10,10,20,facts),{marketCap:100e6,enterpriseValue:120e6,priceEarnings:5,priceSales:1,priceFcf:4,evSales:1.2});});
test('missing or negative earnings and FCF withhold relevant multiples',()=>{const r=annualMultiples(10,10,null,{...facts,netIncome:-1,capex:40e6});assert.equal(r.priceEarnings,null);assert.equal(r.priceFcf,null);assert.equal(r.evSales,null);assert.equal(r.priceSales,1);});
test('invalid prices and nonpositive simplified EV are handled',()=>{assert.equal(annualMultiples(0,10,0,facts),null);const r=annualMultiples(10,10,-200,facts);assert.equal(r.enterpriseValue,null);assert.equal(r.evSales,null);assert.equal(annualMultiples(10,10,0,null).priceEarnings,null);});
