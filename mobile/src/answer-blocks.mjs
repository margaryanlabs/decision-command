// Bounded, text-only Markdown subset. No HTML, URL loading, or fabricated evidence.
const header=/^ {0,3}(#{1,3})[ \t]+(.+)$/;
const bullet=/^ {0,3}([-+*]|\d{1,4}[.)])[ \t]+(.+)$/;
const fence=/^ {0,3}(~~~|```)([^`~]*)$/;
function cells(line){
 const s=line.trim();
 if(!s.includes('|')||s.includes('\\|')||s.includes('`'))return null;
 const a=s.replace(/^\|/,'').replace(/\|$/,'').split('|').map(v=>v.trim());
 return a.length>=2&&a.length<=12?a:null;
}
function tableAt(lines,i){
 const columns=cells(lines[i]??''),rule=cells(lines[i+1]??'');
 if(!columns||!rule||columns.length!==rule.length||!rule.every(v=>/^:?-{3,}:?$/.test(v)))return null;
 return {columns,alignment:rule.map(v=>v.startsWith(':')&&v.endsWith(':')?'center':v.endsWith(':')?'end':'start')};
}
export function answerBlocks(value){
 if(typeof value!=='string'||!value.trim())return [];
 const lines=value.replace(/\r\n?/g,'\n').split('\n'),out=[];
 let i=0;
 while(i<lines.length){
  const line=lines[i];
  if(!line.trim()){i++;continue}
  const start=fence.exec(line);
  if(start){
   let j=i+1;while(j<lines.length&&lines[j].trim()!==start[1])j++;
   if(j<lines.length){out.push({kind:'code',text:lines.slice(i+1,j).join('\n')});i=j+1;continue}
   out.push({kind:'paragraph',text:lines.slice(i).join('\n')});break;
  }
  const h=header.exec(line);if(h){out.push({kind:'heading',level:h[1].length,text:h[2]});i++;continue}
  const table=tableAt(lines,i);
  if(table){
   const {columns,alignment}=table;
   const rows=[];let j=i+2;
   while(j<lines.length&&lines[j].trim()){
    const row=cells(lines[j]);if(!row||row.length!==columns.length)break;
    rows.push(row);j++;
   }
   if(rows.length){out.push({kind:'table',columns,alignment,rows});i=j;continue}
  }
  const b=bullet.exec(line);
  if(b){
   const ordered=/^\d/.test(b[1]),items=[b[2]],startNumber=ordered?parseInt(b[1],10):null;let j=i+1;
   while(j<lines.length){const m=bullet.exec(lines[j]);if(!m||/^\d/.test(m[1])!==ordered||(ordered&&parseInt(m[1],10)!==startNumber+items.length))break;items.push(m[2]);j++}
   out.push({kind:'list',ordered,start:startNumber,items});i=j;continue;
  }
  let j=i+1;
  while(j<lines.length&&lines[j].trim()&&!header.test(lines[j])&&!bullet.test(lines[j])&&!fence.test(lines[j])&&!tableAt(lines,j))j++;
  out.push({kind:'paragraph',text:lines.slice(i,j).join('\n')});i=j;
 }
 return out;
}

// Conservative inline subset: only paired bold and literal code; never HTML, links or math interpretation.
// Code spans are kept literal, including receipt-like text. Unmatched delimiters remain text.
export function answerInline(value){
 if(typeof value!=='string'||!value)return [];
 const result=[];let cursor=0;
 const pattern=/\x60([^\x60\n]+)\x60|\*\*([^*\n]+)\*\*/g;
 for(const m of value.matchAll(pattern)){
  const start=m.index,end=start+m[0].length;
  // Do not partially consume escaped or nested delimiters.
  if(value[start-1]==='\\'||value[start-1]===m[0][0]||value[end]===m[0][0])continue;
  if(start>cursor)result.push({kind:'text',text:value.slice(cursor,start)});
  result.push({kind:m[1]!==undefined?'code':'strong',text:m[1]??m[2]});
  cursor=end;
 }
 if(cursor<value.length)result.push({kind:'text',text:value.slice(cursor)});
 return result;
}
