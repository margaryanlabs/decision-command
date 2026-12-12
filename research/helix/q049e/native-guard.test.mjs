import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,symlinkSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {gitBlob,checkBlob,checkLocalPins} from "./native-guard.mjs";
const root=mkdtempSync(join(tmpdir(),"helix-pin-"));
try{
 const a=Buffer.from("hello\n"),h="ce013625030ba8dba906f756967f9e9ca394464a";
 assert.equal(gitBlob(a),h);
 assert.equal(gitBlob(Buffer.alloc(0)),"e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
 mkdirSync(join(root,"src"));writeFileSync(join(root,"src/a.mjs"),a);
 assert.deepEqual(checkBlob(join(root,"src/a.mjs"),h),a);
 assert.equal(checkLocalPins(root,{"src/a.mjs":h}),1);
 assert.throws(()=>checkBlob(join(root,"src/a.mjs"),"bad"),/INVALID_PIN/);
 assert.throws(()=>checkLocalPins(root,{}),/INVALID_PIN_SET/);
 assert.throws(()=>checkLocalPins(root,{"../escape":h}),/INVALID_PATH/);
 assert.throws(()=>checkLocalPins(root,{"/absolute":h}),/INVALID_PATH/);
 assert.throws(()=>checkLocalPins(root,{"src/./a.mjs":h}),/INVALID_PATH/);
 assert.throws(()=>checkLocalPins(root,{"src/missing":h}),/ENOENT/);
 assert.throws(()=>checkBlob(join(root,"src"),h),/NOT_FILE/);
 symlinkSync(join(root,"src/a.mjs"),join(root,"alias.mjs"));
 assert.throws(()=>checkLocalPins(root,{"alias.mjs":h}),/PATH_ESCAPE_OR_ALIAS/);
 writeFileSync(join(root,"src/a.mjs"),Buffer.from("hello\n\n"));
 assert.throws(()=>checkLocalPins(root,{"src/a.mjs":h}),/PIN_MISMATCH/);
}finally{rmSync(root,{recursive:true,force:true});}
