// Local, bounded CSV inspection only. Mirrors the restricted financial CSV schema.
export const MAX_FINANCIAL_CSV_BYTES=64*1024;
const units=Object.freeze({REVENUE:"USD",NET_INCOME:"USD",FREE_CASH_FLOW:"USD",DILUTED_EPS:"USD_PER_SHARE",CLOSE:"USD",RETURN:"PERCENT"});
const decimal=/^-?(?:0|[1-9][0-9]{0,15})(?:\.[0-9]{1,8})?$/;
function validDate(value){
 if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value))return false;
 const [y,m,d]=value.split("-").map(Number);
 const days=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
 return y>=1&&m>=1&&m<=12&&d>=1&&d<=days[m-1];
}
export function parseLocalFinancialCsv(text){
 if(typeof text!=="string"||text.length>MAX_FINANCIAL_CSV_BYTES||/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f-\u009f\u2028\u2029]/u.test(text))return null;
 const lines=text.replace(/^\uFEFF/,"").split(/\r\n|\n|\r/);
 if(lines.at(-1)==="")lines.pop();
 if(lines.length<2||lines.length>129||lines[0]!=="metric,value,unit,period_end")return null;
 const seen=new Set(),observations=[];
 for(let i=1;i<lines.length;i++){
  const line=lines[i];
  if(line.length>256||line.includes('"'))return null;
  const cells=line.split(",");
  if(cells.length!==4)return null;
  const [metric,value,unit,period]=cells;
  if(!Object.hasOwn(units,metric)||units[metric]!==unit||!decimal.test(value)||!validDate(period))return null;
  if(metric==="CLOSE"&&(value.startsWith("-")||!/[1-9]/.test(value)))return null;
  const key=metric+":"+period;if(seen.has(key))return null;seen.add(key);
  observations.push({metric,value_decimal:value,unit,period_end:period,source_row:i+1});
 }
 return {state:"csv-inspected",source:"USER_SUPPLIED",verification:"UNVERIFIED_CONTENT",instrument:null,observations};
}
