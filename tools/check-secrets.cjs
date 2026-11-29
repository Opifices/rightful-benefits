#!/usr/bin/env node
// Heuristic secret detection. Git mode checks the index; ZIP mode checks the filesystem.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const skippedDirs = new Set(['.git','node_modules','dist','__pycache__','.vite','coverage']);
const ownFiles = new Set(['tools/check-secrets.cjs','tools/check-secrets.sh']);
const normalize = p => p.split(path.sep).join('/');
const suspiciousName = p => /(^|\/)\.env(?:\.(?!example(?:$|\/))[^/]+)?$|service-account|-key\.json$/i.test(p);
const suspiciousContent = /FIREBASE_APPCHECK_DEBUG_TOKEN\s*=\s*["'][0-9a-f-]{20,}|-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/i;
const git = (cwd,args) => spawnSync('git',args,{cwd,maxBuffer:64*1024*1024,windowsHide:true});
function* walk(cwd,dir='') {
  for(const entry of fs.readdirSync(path.join(cwd,dir),{withFileTypes:true})) {
    const rel=path.join(dir,entry.name);
    if(entry.isDirectory()) { if(!skippedDirs.has(entry.name)) yield* walk(cwd,rel); }
    else if(entry.isFile() || entry.isSymbolicLink()) yield normalize(rel);
  }
}
function scan(cwd,{requireGit=false}={}) {
  cwd=path.resolve(cwd);
  const top=git(cwd,['rev-parse','--show-toplevel']);
  const indexed=top.status===0 && path.resolve(top.stdout.toString().trim())===cwd;
  if(requireGit&&!indexed) throw Error('Git index required but unavailable. No scan performed.');
  let files;
  if(indexed) {
    const result=git(cwd,['ls-files','-z','--cached']);
    if(result.status!==0) throw Error('Unable to enumerate Git index.');
    files=[...new Set(result.stdout.toString().split('\0').filter(Boolean))];
  } else files=[...walk(cwd)];
  let checked=0; const findings=[];
  for(const file of files) {
    if(ownFiles.has(file)) continue;
    if(suspiciousName(file)) { findings.push({file,kind:'filename'}); continue; }
    let buffer;
    if(indexed) {
      const blob=git(cwd,['show',`:${file}`]);
      if(blob.status!==0) throw Error(`Unable to read indexed file: ${file}`);
      buffer=blob.stdout;
    } else {
      const absolute=path.join(cwd,file);
      if(fs.lstatSync(absolute).isSymbolicLink()) { findings.push({file,kind:'unreviewed symlink'}); continue; }
      buffer=fs.readFileSync(absolute);
    }
    checked++;
    if(!buffer.includes(0) && suspiciousContent.test(buffer.toString('utf8'))) findings.push({file,kind:'content'});
  }
  return {mode:indexed?'Git index':'ZIP filesystem',checked,findings};
}
if(require.main===module) {
  try {
    const result=scan(root,{requireGit:process.argv.includes('--git')});
    for(const f of result.findings) console.error(`${f.kind}: ${f.file}`);
    console.log(`${result.mode}: ${result.checked} files checked; ${result.findings.length} findings. Heuristic only.`);
    process.exitCode=result.findings.length?1:0;
  } catch(e) { console.error(e.message);process.exitCode=2; }
}
module.exports={scan};
