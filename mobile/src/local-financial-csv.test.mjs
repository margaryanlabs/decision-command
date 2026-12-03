import test from "node:test";
import assert from "node:assert/strict";
import {parseLocalFinancialCsv as parse} from "./local-financial-csv.mjs";
const header="metric,value,unit,period_end\n",valid="REVENUE,1234567890123456.12345678,USD,2024-02-29";
test("retains exact decimals, row provenance and unknown instrument",()=>{const r=parse(header+valid);assert.equal(r.verification,"UNVERIFIED_CONTENT");assert.equal(r.instrument,null);assert.deepEqual(r.observations,[{metric:"REVENUE",value_decimal:"1234567890123456.12345678",unit:"USD",period_end:"2024-02-29",source_row:2}])});
test("rejects malformed financial values, formulas, controls and dates",()=>{for(const row of ["REVENUE,=1+1,USD,2024-02-29","CLOSE,-1,USD,2024-01-01","CLOSE,0.000,USD,2024-01-01","REVENUE,1e9,USD,2024-01-01","REVENUE,01,USD,2024-01-01","REVENUE,1,EUR,2024-01-01","REVENUE,1,USD,2025-02-29","REVENUE,1,USD,0000-01-01","REVENUE,1,USD,2024-01-01\t",'"REVENUE",1,USD,2024-01-01'])assert.equal(parse(header+row),null)});
test("enforces exact header, unique metric periods and bounded rows",()=>{assert.equal(parse("ticker,value\nBTC,1"),null);assert.equal(parse(header+valid+"\n"+valid),null);assert.equal(parse(header+valid+"\n\n"),null);assert.equal(parse(header+"x".repeat(65536)),null);assert.equal(parse(header+Array.from({length:129},(_,i)=>"REVENUE,1,USD,"+(1900+i)+"-01-01").join("\n")),null)});
test("accepts UTF8 BOM and common line endings without creating extra rows",()=>{for(const nl of ["\n","\r\n","\r"])assert.equal(parse("\uFEFF"+header.trimEnd()+nl+valid+nl).observations.length,1)});
