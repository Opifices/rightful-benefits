import { useState } from 'react';
import type { Services } from './services';
import { officialText, PUBLIC_LAW_DEMO } from '../ai/publicText';
import type { RuleDiff } from '../ai/prompts';
import { parseRulePack } from '../domain/pack';

export const EditorPage = ({ services }: { services: Services }) => {
  const [diff,setDiff] = useState<RuleDiff|null>(null);
  const [packText,setPackText] = useState(()=>JSON.stringify(services.loaded.pack,null,2));
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const gw=services.gateway;
  const validate = () => {
    const pack=parseRulePack(JSON.parse(packText));
    const [year,revision]=pack.version.split('.').map(Number);
    const [oldYear,oldRevision]=services.loaded.pack.version.split('.').map(Number);
    if(pack.packId!==services.loaded.pack.packId || year!==oldYear || revision===undefined || oldRevision===undefined || revision<=oldRevision) throw Error('Use the same pack ID and year, with a higher revision.');
    return pack;
  };
  const fail=(e:unknown)=>setMessage(e instanceof Error?e.message:'Validation failed.');
  return <section className="editor-workspace"><p className="eyebrow">PUBLIC LAW / REVIEW WORKSPACE</p><h1>Rule editor</h1><p>Public law only. This release does not accept pasted text for cloud comparison or publish from the browser.</p>
    {!gw && <p>Cloud comparison needs a Firebase configuration. Local validation and export remain available.</p>}
    <h3>1. Compare public statutory excerpts</h3><p>Compare two routes in the same statute, not historical versions. The model output is advisory only.</p>
    <div className="law-excerpts"><div><h4>Article 11.2</h4><p lang="es">{PUBLIC_LAW_DEMO.prior}</p></div><div><h4>Article 11.5</h4><p lang="es">{PUBLIC_LAW_DEMO.current}</p></div></div><a href="https://www.boe.es/buscar/act.php?id=BOE-A-2021-21007#a11" target="_blank" rel="noreferrer">Official source (BOE)</a>{' '}
    <button disabled={!gw||busy} onClick={async()=>{setBusy(true);setDiff(null);setMessage('');try{const result=await gw!.diffRuleVersions(officialText(PUBLIC_LAW_DEMO.prior),officialText(PUBLIC_LAW_DEMO.current));setDiff(result.value);}catch(e){fail(e);}finally{setBusy(false);}}}>Compare public excerpts in the cloud</button>
    {diff && <ul>{diff.changes.map((c,i)=><li key={i}><b>{c.article}</b>: {c.summary}<br/><del>{c.before}</del><br/><ins>{c.after}</ins></li>)}</ul>}
    <h3>2. Validate and export a draft rule pack</h3><p>Only public legal rules. Independent legal review and regression tests are required before administrator-controlled publication.</p>
    <label>Rule pack JSON<textarea rows={14} value={packText} onChange={e=>{setPackText(e.target.value);setMessage('');}} spellCheck={false}/></label>
    <button onClick={()=>{try{parseRulePack(JSON.parse(packText));setMessage('Structure and rule expressions are valid; this is not legal validation.');}catch(e){fail(e);}}}>Validate</button>{' '}
    <button onClick={()=>{try{const pack=validate();const url=URL.createObjectURL(new Blob([JSON.stringify(pack,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`${pack.packId}.${pack.version}.draft.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage('Draft exported locally; not published.');}catch(e){fail(e);}}}>Export validated draft</button>
    {message && <pre role="status" className="note">{message}</pre>}
  </section>;
};
