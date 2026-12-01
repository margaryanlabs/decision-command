import {mkdirSync,writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
const out=fileURLToPath(new URL('../public/icons/',import.meta.url));
const rgb=s=>Buffer.from(s,'hex');
const bg=rgb('0A0A0C'),tile=rgb('0A0A0C'),border=rgb('303036'),ink=rgb('F5F5F6'),brand=rgb('681A2B');
const left=[[8.5,11.5],[19.7,29],[15,29],[6.8,16.1]],right=[[31.5,11.5],[20.3,29],[25,29],[33.2,16.1]];
function inside(x,y,poly){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [a,b]=poly[i],[c,d]=poly[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes}return yes}
function rounded(x,y,inset,r){const lo=inset+r,hi=40-inset-r;return x>=inset&&x<=40-inset&&y>=inset&&y<=40-inset&&Math.hypot(x-Math.max(lo,Math.min(hi,x)),y-Math.max(lo,Math.min(hi,y)))<=r}
function edgeDistance(x,y,poly){let min=Infinity;for(let i=0;i<poly.length;i++){const [a,b]=poly[i],[c,d]=poly[(i+1)%poly.length],dx=c-a,dy=d-b;const u=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));min=Math.min(min,Math.hypot(x-a-u*dx,y-b-u*dy))}return min}
function sample(x,y){
 if(!rounded(x,y,.5,11.5))return bg;
 if(!rounded(x,y,1.5,10.5))return border;
 if(Math.hypot(x-Math.max(18.25,Math.min(21.75,x)),y-22.3)<=.7)return tile;
 if(edgeDistance(x,y,right)<=.325)return ink;if(inside(x,y,left))return ink;if(inside(x,y,right))return brand;return tile;
}
function crc32(b){let n=0xffffffff;for(const v of b){n^=v;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)}return (n^0xffffffff)>>>0}
function chunk(type,data){const name=Buffer.from(type),head=Buffer.alloc(4),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);tail.writeUInt32BE(crc32(Buffer.concat([name,data])));return Buffer.concat([head,name,data,tail])}
function png(size,scale){
 const raw=Buffer.alloc(size*(size*3+1));for(let y=0;y<size;y++)for(let x=0;x<size;x++){let v=[0,0,0];for(const oy of [.25,.75])for(const ox of [.25,.75]){const c=sample(((x+ox)/size-.5)*40/scale+20,((y+oy)/size-.5)*40/scale+20);for(let k=0;k<3;k++)v[k]+=c[k]}const at=y*(size*3+1)+1+x*3;for(let k=0;k<3;k++)raw[at+k]=Math.round(v[k]/4)}
 const head=Buffer.alloc(13);head.writeUInt32BE(size);head.writeUInt32BE(size,4);head[8]=8;head[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])
}
mkdirSync(out,{recursive:true});
for(const [name,size,scale] of [['veto-192.png',192,.88],['veto-512.png',512,.88],['veto-maskable-512.png',512,.56],['apple-touch-icon.png',180,.88]])writeFileSync(out+name,png(size,scale));
