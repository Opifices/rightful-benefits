const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {scan}=require('./check-secrets.cjs');
test('ZIP mode checks secrets but ignores example env and dependencies',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rightful-scan-'));
 try {
  fs.writeFileSync(path.join(dir,'.env.example'),'VITE_FIREBASE_API_KEY=');fs.mkdirSync(path.join(dir,'node_modules'));fs.writeFileSync(path.join(dir,'node_modules','.env'),'ignored');
  assert.equal(scan(dir).findings.length,0);fs.writeFileSync(path.join(dir,'.env.local'),'example');
  fs.writeFileSync(path.join(dir,'bad.txt'),'-----BEGIN '+'PRIVATE KEY-----');
  assert.equal(scan(dir).findings.length,2);assert.throws(()=>scan(dir,{requireGit:true}));
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
