// Compatibility entry point: use the real Vite build, not TypeScript's removed JS API.
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const vite=path.join(path.dirname(require.resolve('vite/package.json')),'bin','vite.js');
const result=spawnSync(process.execPath,[vite,'build','--mode','manual','--outDir','../preview','--emptyOutDir'],{cwd:__dirname,stdio:'inherit'});
if(result.error) throw result.error;
process.exitCode=result.status??1;
