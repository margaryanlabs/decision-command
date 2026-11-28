import {closeSync,constants,fstatSync,openSync,readSync} from 'node:fs';
// Local artifact guard, not origin authentication. No unbounded file reads.
export function readBoundedFile(path,maxBytes){
 if(typeof path!=='string'||!path||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>64*1024*1024)return null;
 let fd;
 try{
  fd=openSync(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0)|(constants.O_NONBLOCK??0));
  const before=fstatSync(fd);
  if(!before.isFile()||!Number.isSafeInteger(before.size)||before.size<1||before.size>maxBytes)return null;
  const bytes=Buffer.alloc(before.size+1);let offset=0;
  while(offset<bytes.length){const n=readSync(fd,bytes,offset,bytes.length-offset,null);if(n===0)break;offset+=n;}
  const after=fstatSync(fd);
  if(offset!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs)return null;
  return bytes.subarray(0,offset);
 }catch{return null;}
 finally{if(fd!==undefined)try{closeSync(fd);}catch{}}
}
