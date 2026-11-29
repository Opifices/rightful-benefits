import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Services } from './services';
import { useSession } from './useSession';
import { FACTS, FACT_KEYS, type FactKey, type FactEntry, type FactValue, type Profile } from '../domain/facts';
import { DOCUMENT_LABELS, DOCUMENT_TYPES, type DocumentFacts, type DocumentType } from '../domain/documents';
import { validDocument } from '../domain/evidence';
import type { RequirementResult, Status, Verdict } from '../domain/evaluator';
import { templateSheet } from '../domain/nextStep';
import { PROMPTS, intakeInput, intakeToFacts, judgeInput, payslipInput } from '../ai/prompts';
import { publicFromPassage } from '../ai/publicText';
import { privateValuesOf } from '../ai/privateValues';
import type { DeviceAvailability } from '../ai/backend';
import { SessionVault } from '../data/vault';
import { demoNotes, demoPayslip, demoProfile } from './demo';
import { isIsoDate } from '../domain/dates';
import { validFactValue, supportsApplicationDate } from '../domain/inputValidation';
import { EvidencePanel } from './EvidencePanel';
import { ActionPlan } from './ActionPlan';

const STATUS: Record<Status, string> = { MET: 'Met', PENDING: 'Pending', NOT_MET_BY_RULE: 'Not met by rule' };
const VERDICT: Record<Verdict, string> = { LIKELY: 'Passes preliminary screening', PENDING: 'Pending', UNLIKELY_BY_RULE: 'Unlikely by this rule' };
const vault = new SessionVault();

const restoreSession = (raw: unknown): { profile: Profile; documents: DocumentFacts[]; notes: string; synthetic: boolean; lastValidDate?: string } => {
  if (!raw || typeof raw !== 'object') throw new Error('No saved session');
  const data = raw as { profile?: Profile; documents?: DocumentFacts[]; notes?: string; synthetic?: boolean; schema?: string; lastValidDate?: unknown };
  if (!data.profile || typeof data.profile !== 'object' || !Array.isArray(data.documents) || typeof data.notes !== 'string' || data.notes.length > 1500) throw new Error('Invalid saved session');
  const profile: Profile = {};
  for (const key of FACT_KEYS) {
    if (key === 'assets.grossExcludingHome' || key === 'assets.debts') continue;
    const entry = data.profile[key]; if (!entry) continue;
    const spec = FACTS[key]; const v = entry.value;
    if (!validFactValue(key, v)) throw new Error('Invalid saved fact');
    if (!['stated','document','confirmed-suggestion'].includes(entry.provenance)) throw new Error('Invalid provenance');
    // Legacy V2 inferred income from document averages; require a fresh household declaration.
    if (['Income','Assets'].includes(spec.group) && (entry.provenance !== 'stated' || data.schema !== '3.1')) continue;
    profile[key] = entry;
  }
  if (new Set(data.documents.map(d => d?.id)).size !== data.documents.length || !data.documents.every(d => d && typeof d.id === 'string' && DOCUMENT_TYPES.includes(d.type) && validDocument(d) && (d.issuer === null || typeof d.issuer === 'string'))) throw new Error('Invalid saved document');
  return { profile, documents: data.documents, notes: data.notes, synthetic: data.synthetic === true, lastValidDate: data.schema === '3.1' && isIsoDate(data.lastValidDate) ? data.lastValidDate : undefined };
};

// Document IDs are local identifiers, not credentials. The fallback also supports the manual HTTP preview.
const newDocumentId = () => typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');

const readFile = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

export const SessionPage = ({ services }: { services: Services }) => {
  const { pack } = services.loaded;
  const s = useSession(pack);
  const gw = services.gateway;
  const [device, setDevice] = useState<DeviceAvailability>('unavailable');
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<'progress' | 'success' | 'error'>('progress');
  const [draft, setDraft] = useState<Array<{ fact: FactKey; value: number | boolean | string }>>([]);
  const [docDraft, setDocDraft] = useState<DocumentFacts | null>(null);
  const [why, setWhy] = useState<RequirementResult | null>(null);
  const [showSheet, setShowSheet] = useState(false);
  const [step, setStep] = useState(0);
  const contentRef = useRef<HTMLFieldSetElement>(null);
  const pendingFact = useRef<FactKey | null>(null);
  const focusRequested = useRef(false);
  const [focusTick, setFocusTick] = useState(0);
  const [cloudExplanation,setCloudExplanation]=useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [synthetic, setSynthetic] = useState(false);
  const [sessionRevision, setSessionRevision] = useState(0);
  const ledger = useSyncExternalStore(services.ledger.subscribe, services.ledger.entries);

  useEffect(() => {
    let active = true;
    if (!gw) return;
    const refresh = () => gw.deviceAvailability().then(value => { if (active) setDevice(value); }).catch(() => { if (active) setDevice('unavailable'); });
    void refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, [gw]);
  const navigate = (next: number, fact: FactKey | null = null) => {
    pendingFact.current = fact; focusRequested.current = true; setWhy(null); setStep(next); setFocusTick(n => n + 1);
  };
  useEffect(() => {
    if (!focusRequested.current || busy) return;
    focusRequested.current = false;
    const field = pendingFact.current ? document.getElementById(`fact-${pendingFact.current}`) : null;
    pendingFact.current = null;
    if (field) { const details = field.closest('details'); if (details) details.open = true; }
    const target = field ?? contentRef.current?.querySelector<HTMLElement>('section:not([hidden]) h2');
    if (target) { target.focus({preventScroll:true}); target.scrollIntoView?.({block: field ? 'center' : 'start'}); }
  }, [step, focusTick, busy]);
  useEffect(() => () => services.setPrivateValues([]), [services]);
  useEffect(() => { setWhy(null); setShowSheet(false); }, [s.evaluation]);
  useEffect(() => services.setPrivateValues(privateValuesOf(s.profile, s.documents, s.notes)), [s.profile, s.documents, s.notes, services]);

  const run = async (label: string, task: () => Promise<void>, success = '') => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessageKind('progress'); setMessage(`${label}…`);
    try { await task(); setMessageKind('success'); setMessage(success); }
    catch (e) {
      const code = e instanceof Error ? e.name : 'Error';
      const guidance: Record<string,string> = {
        LocalModelUnavailable: 'The on-device model could not complete this task. Use manual entry or check Chrome model availability. No cloud fallback is allowed.',
        PolicyViolation: 'The privacy check blocked or discarded the request. Review the inference ledger before retrying.',
        ModelOutputInvalid: 'The model output could not be validated. Enter the facts manually.',
        FeatureDisabled: 'This feature is disabled by the current configuration.',
        CloudCallFailed: 'The public cloud request failed. Check connectivity and Firebase configuration.'
      };
      setMessageKind('error');
      setMessage(label === 'Deleting session' ? 'The working session was cleared, but saved data deletion could not be confirmed. Close other Rightful tabs and retry deletion.' : label === 'Restoring session' ? 'No readable saved session was restored. Your current household has not been replaced.' : label === 'Saving session' ? 'The encrypted copy could not be saved. Your current working session remains open.' : guidance[code] ?? `${label} could not complete. Retry or use manual entry.`);
    } finally { lock.current = false; setBusy(false); }
  };
  const ready = gw !== null && device === 'available';
  const appDate = s.evaluation.applicationDate;
  const supportedDate = supportsApplicationDate(pack,s.profile['application.date']?.value);

  const resetDrafts = () => { setSessionRevision(n=>n+1); setCloudExplanation(''); setDraft([]); setDocDraft(null); setWhy(null); setShowSheet(false); setProgress(null); setMessage(''); if (fileInput.current) fileInput.current.value = ''; };
  const hasWork = Boolean(contentRef.current?.querySelector('[aria-invalid="true"]') || synthetic || s.notes || s.documents.length || draft.length || docDraft || Object.keys(s.profile).some(k => k !== 'application.date'));
  const mayReplace = () => !hasWork || window.confirm('Replace the current working session? Any previously saved encrypted copy will remain in this browser.');
  const clearWorking = () => { resetDrafts(); s.wipe(); setSynthetic(false); services.setPrivateValues([]); services.ledger.clear(); navigate(0); };
  const startBlank = () => { if (lock.current || !mayReplace()) return; clearWorking(); setMessageKind('success'); setMessage('Blank session started. A previously saved copy, if any, has not been deleted.'); };
  const loadDemo = () => { if (lock.current || !mayReplace()) return; resetDrafts(); services.setPrivateValues([]); services.ledger.clear(); s.setProfile(demoProfile()); s.setDocuments([demoPayslip]); s.setNotes(demoNotes); setSynthetic(true); navigate(2); };
  const loadSecond = () => { if (lock.current || !mayReplace()) return; resetDrafts(); services.setPrivateValues([]); services.ledger.clear(); const profile = demoProfile(); profile['income.priorYearAnnual'] = { value: 21000, provenance: 'stated' }; profile['income.currentYearMonthlyAverage'] = {value:890,provenance:'stated'}; s.setProfile(profile); s.setDocuments([{ id: 'demo-annual', type: 'tax_return', periodStart: '2025-01-01', periodEnd: '2025-12-31', amount: 21000, issuer: 'Synthetic certificate' }]); s.setNotes('Fictional household: both annual and current-year countable household income have been declared independently. The tax return is evidence of a period; it does not calculate the household income.'); setSynthetic(true); navigate(2); };
  const editFact = (key: FactKey) => navigate(0, key);
  const exportLedger = () => { const report={version:'3.1', kind:'gateway-metadata-only', warning:'Not network proof; no prompts or answers included.', entries:ledger}; const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})); const a=document.createElement('a'); a.href=url; a.download='rightful-inference-ledger.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); };
  const extractPayslip = async (file: File) => {
    if (!ready || !gw) return;
    if (!['image/jpeg','image/png'].includes(file.type) || file.size > 10 * 1024 * 1024) { setMessageKind('error'); setMessage('Choose a JPEG or PNG of at most 10 MB.'); return; }
    setDocDraft(null);
    await run('Reading document on this device', async () => {
      const r = await gw.runPrivate(PROMPTS.payslipExtract, payslipInput(file.type === 'image/png' ? 'image/png' : 'image/jpeg', await readFile(file)));
      setDocDraft({ id: newDocumentId(), type: r.value.documentType, periodStart: r.value.periodStart ?? '', periodEnd: r.value.periodEnd ?? '', amount: r.value.amount, issuer: r.value.issuer });
    }, 'The SDK reported a local response. Review every field before confirming.');
  };
  const steps = ['Household', 'Documents', 'Evidence & routes', 'Action plan', 'Privacy audit'];
  return (
    <div className="workspace">
      <section className={`hero ${synthetic || step !== 0 ? 'hero-compact' : ''}`} aria-label="Rightful overview">
        <div><p className="eyebrow">Independent benefits guidance for Spain</p><h1>Find financial support for your household</h1><p>Check which income support routes may apply, what your documents cover, and what to do next.</p><small>IMV and CAPI · 2026 pilot · Not a government service or official decision.</small></div>
        <div className="hero-actions"><p className="demo-title">Explore two fictional cases</p>
          <button className="primary" disabled={busy} onClick={loadDemo}>María: October payslip</button><small>01 / An October payslip cannot prove last year’s income.</small>
          <button disabled={busy} onClick={loadSecond}>Compare income routes</button><small>02 / Compare the general and current-year routes.</small>
          <small className="demo-disclosure">Preloaded facts only. No model calls are simulated.</small>
        </div>
      </section>
      <div className="sessionbar"><span className="pill">{ready ? 'On-device model available' : gw ? 'AI configured · local model not ready' : 'Manual screening · AI not configured'}</span>{synthetic && <span className="pill demo">Fictional session</span>}
        <div className="session-actions"><button disabled={busy} onClick={startBlank}>New blank session</button>
          <details className="session-menu"><summary>Session storage</summary><div>
            <p className="muted">Optional encrypted copy in this browser. Unsaved working data is temporary.</p>
            <button disabled={busy} onClick={() => {if(window.confirm('Save an encrypted copy of confirmed facts, documents and notes in this browser? This replaces any previous saved copy. Unconfirmed drafts are not saved. Anyone with access to this browser profile may be able to restore it.')) void run('Saving session', () => vault.save({ schema: '3.1', profile: s.profile, lastValidDate: s.lastValidDate, documents: s.documents, notes: s.notes, synthetic }), 'Encrypted copy saved in this browser.');}}>Save encrypted (with consent)</button>
            <button disabled={busy} onClick={() => { if (!mayReplace()) return; void run('Restoring session', async () => { const data = restoreSession(await vault.load()); resetDrafts(); s.setProfile(data.profile, data.lastValidDate); s.setDocuments(data.documents); s.setNotes(data.notes); services.ledger.clear(); setSynthetic(data.synthetic); navigate(0); }, 'Saved session restored. Recheck facts before relying on the screening.'); }}>Restore saved session</button>
            <button className="danger" disabled={busy} onClick={() => { if (!window.confirm('Clear the working session and delete the saved encrypted copy in this browser?')) return; void run('Deleting session', async () => { clearWorking(); await vault.wipe(); }, 'Working session cleared and saved copy deleted.'); }}>Delete session &amp; saved copy</button>
          </div></details>
        </div></div>
      <div className={`feedback feedback-${messageKind}`} role={messageKind === 'error' ? 'alert' : 'status'}>{message}</div>
      <nav className="steps" aria-label="Session steps">{steps.map((label, i) => <button key={label} disabled={busy} aria-current={step === i ? 'step' : undefined} onClick={() => navigate(i)}><span>{String(i + 1).padStart(2, '0')}</span>{label}</button>)}</nav>
      <fieldset ref={contentRef} disabled={busy} className="step-content" aria-label={steps[step]} aria-busy={busy}>
      <section hidden={step !== 0}>
        <p className="eyebrow">Step 1 of 5 · Household</p><h2 tabIndex={-1}>Start with the household</h2>
        <p>Answer what you know. Leave uncertain facts unknown rather than guessing.</p><details className="card"><summary>On-device model setup</summary>
        <p>{gw ? `Model status: ${device === 'available' ? 'Ready for local processing' : device === 'downloadable' ? 'Download required' : device === 'downloading' ? 'Downloading' : 'Unavailable in this browser'}` : 'AI is not configured in this build. You can complete screening manually.'}</p>
        {gw && device !== 'available' && device !== 'unavailable' && (
          <button onClick={() => run('Model setup', async () => { await gw.prepareDevice((f) => setProgress(f)); setDevice(await gw.deviceAvailability()); })}>
            Set up on-device model {progress !== null && `(${Math.round(progress * 100)}%)`}
          </button>
        )}
        </details>
        <label>Optional household notes (processed on this device)
          <textarea rows={4} value={s.notes} onChange={(e) => { s.setNotes(e.target.value); setDraft([]); }} maxLength={1500} />
        </label>
        <button disabled={!ready || !s.notes} onClick={() => run('Reading the description', async () => {
          const r = await gw!.runPrivate(PROMPTS.intakeExtract, intakeInput(s.notes));
          const suggestions = intakeToFacts(r.value).filter(d=>validFactValue(d.fact,d.value)); setDraft(suggestions); 
        }, 'Review any suggested facts below. If none appear, continue manually.')}>Suggest facts on device</button>
        {draft.length > 0 && (
          <div className="card">
            <p>Confirm each value with the family. Statutory income and asset totals must be calculated independently; they are never copied from these suggestions.</p>
            {draft.map((d) => (
              <p key={d.fact}>{FACTS[d.fact].label}: <b>{String(d.value)}</b>{' '}
                <button onClick={() => { s.setFact(d.fact, d.value, 'confirmed-suggestion'); setDraft(draft.filter((x) => x.fact !== d.fact)); }}>Confirm</button></p>
            ))}
          </div>
        )}

        <h3>Household facts</h3>
        {(['Applicant', 'Household', 'Income', 'Assets', 'Application', 'Exceptions'] as const).map(group => <details className="card fact-group" key={group} open={group === 'Applicant' || group === 'Household' || group === 'Income'}><summary>{group}</summary>{FACT_KEYS.filter(key => FACTS[key].group === group && key !== 'assets.grossExcludingHome' && key !== 'assets.debts').map((key) => {
          const entry = s.profile[key];
          return <FactField key={`${sessionRevision}-${key}`} fact={key} entry={entry} onChange={value => s.setFact(key,value)} />;
        })}</details>)}
        <button className="primary" onClick={() => navigate(1)}>Continue to documents</button>
      </section>
      <section hidden={step !== 1}>
        <p className="eyebrow">Step 2 of 5 · Documents</p><h2 tabIndex={-1}>Add and review documents</h2>
        <p>Extract facts locally or enter them manually. Confirm the document dates and amount; they do not establish countable household income on their own.</p>
        <a href="/demo-payslip.png" download>Get the fictional October payslip</a>
        <div className="document-upload"><label>Payslip photo (JPEG or PNG, up to 10 MB)
          <input ref={fileInput} type="file" accept="image/jpeg,image/png" disabled={!ready} onChange={e => { const file=e.target.files?.[0]; e.target.value=''; if(file && (!docDraft || window.confirm('Replace the unconfirmed document draft?'))) void extractPayslip(file); }} />
        </label><p className="muted">{ready ? 'The image is read on this device and is not saved by Rightful.' : 'Local extraction is unavailable. Use manual entry or check model setup in Household.'}</p></div>
        <button disabled={docDraft !== null} onClick={() => setDocDraft({ id: newDocumentId(), type: 'payslip', periodStart: '', periodEnd: '', amount: null, issuer: null })}>Add document manually</button>
        {docDraft && (
          <div className="card document-draft"><h3>Review document facts</h3><label>Document type
            <select aria-label="Document type" value={docDraft.type} onChange={(e) => setDocDraft({ ...docDraft, type: e.target.value as DocumentType })}>
              {DOCUMENT_TYPES.map((t) => <option key={t} value={t}>{DOCUMENT_LABELS[t]}</option>)}
            </select></label>
            <label>Period start<input type="date" value={docDraft.periodStart} onChange={(e) => setDocDraft({ ...docDraft, periodStart: e.target.value })} aria-label="Period start" /></label>
            <label>Period end<input type="date" value={docDraft.periodEnd} onChange={(e) => setDocDraft({ ...docDraft, periodEnd: e.target.value })} aria-label="Period end" /></label>
            <label>Amount shown on document (EUR, optional)<input aria-label="Document amount in euros" type="number" min="0" step="0.01" placeholder="Amount €" value={docDraft.amount ?? ''} onChange={(e) => setDocDraft({ ...docDraft, amount: e.target.value === '' ? null : Number(e.target.value) })} /></label>
            <p className="muted">{!supportedDate ? 'Confirm a supported application date in Household first.' : !validDocument(docDraft) ? 'Enter valid dates in chronological order and a non-negative amount with at most two decimal places, or leave the amount blank.' : docDraft.periodEnd > appDate ? 'The document ends after the planned application date. Check the dates.' : 'Confirm only the facts visible on this document.'}</p>
            <button className="primary" disabled={!supportedDate || !validDocument(docDraft) || docDraft.periodEnd > appDate} onClick={() => { s.setDocuments([...s.documents, docDraft]); setDocDraft(null); }}>Confirm document</button> <button onClick={() => setDocDraft(null)}>Cancel</button>
          </div>
        )}
        <h3>Confirmed documents ({s.documents.length})</h3>{s.documents.length === 0 && <p className="muted">Add a document or continue without one.</p>}
        <ul className="document-list">{s.documents.map((d) => <li key={d.id}>{DOCUMENT_LABELS[d.type]} · {d.periodStart} → {d.periodEnd} {d.amount !== null && `€${d.amount}`} <button className="link" onClick={() => { s.setDocuments(s.documents.filter(x => x.id !== d.id)); s.setProfile(p => Object.fromEntries(Object.entries(p).filter(([,v]) => v?.documentId !== d.id))); }}>Remove</button></li>)}</ul>
        <button className="primary" onClick={() => navigate(2)}>Review evidence &amp; routes</button>
      </section>
      <section hidden={step !== 2}>
        {!supportedDate ? <div className="note"><h2 tabIndex={-1}>Confirm a supported application date</h2><p>The loaded rule pack has annual parameters for {pack.version.split('.')[0]}. No pathway conclusion is displayed for an unknown or different year.</p><button onClick={()=>editFact('application.date')}>Review application date</button></div> : <>
        <p className="eyebrow">Step 3 of 5 · Evidence and routes</p><div className="section-heading"><h2 tabIndex={-1}>Evidence &amp; eligibility pathways</h2><button className="primary" onClick={() => {setShowSheet(false); navigate(3);}}>See action plan</button></div><p className="screening-notice">Preliminary screening only. Independent legal review is pending; a passing result is not an entitlement decision.</p>{synthetic && <p className="demo-context">Fictional case · initial facts are preloaded. Live calls, if made, appear in the privacy audit.</p>}
        <EvidencePanel evaluation={s.evaluation} documents={s.documents} profile={s.profile} pack={pack} onEdit={() => editFact('income.priorYearAnnual')} />
        <h3>All legal pathways</h3>
        {s.evaluation.programs.map((p) => (
          <div key={p.id} className="card">
            <h3>{p.name} ({p.id.toUpperCase()}) — <span className={`v-${p.verdict}`}>{VERDICT[p.verdict]}</span></h3>
            {p.routes.map((r) => (
              <details key={r.id} open={false}>
                <summary>{r.title} ({r.passage.article}): {VERDICT[r.verdict]}</summary>
                <ul>{r.requirements.map((q) => (
                  <li key={q.id}><span className={q.notApplicable ? 'muted' : `s-${q.status}`}>{q.notApplicable ? 'Not applicable' : STATUS[q.status]}</span> {q.title}{' '}
                    <button className="link" aria-label={`Why I’m asking: ${q.title}`} onClick={() => setWhy(q)}>Why I'm asking</button></li>
                ))}</ul>
              </details>
            ))}
          </div>
        ))}
        {why && <WhyPanel key={why.id} services={services} requirement={why} notes={s.notes} ready={ready} run={run} onConfirmException={(fact) => { s.setFact(fact, true, 'confirmed-suggestion'); setWhy(null); }} onClose={() => setWhy(null)} />}

        <button className="primary" onClick={() => { setShowSheet(false); navigate(3); }}>Continue to next steps</button></>}
      </section>
      <section hidden={step !== 3}>
        {!supportedDate ? <div className="note"><h2 tabIndex={-1}>Application date needs review</h2><p>Confirm a date in the loaded rule-pack year before generating an action plan.</p><button onClick={()=>editFact('application.date')}>Review application date</button></div> : <>
        <p className="eyebrow">Step 4 of 5 · Action plan</p><h2 tabIndex={-1}>Your next steps</h2>
        <p>The rule engine creates this plan from confirmed facts. Model output does not determine eligibility.</p><ActionPlan evaluation={s.evaluation} pack={pack} onFact={editFact}/><h3>Printable summary</h3>
        <button className="primary" onClick={() => setShowSheet(!showSheet)}>{showSheet ? 'Hide summary' : 'Show summary'}</button>{' '}
        {showSheet && <button onClick={() => print()}>Print</button>}
        {showSheet && <pre className="sheet">{templateSheet(s.evaluation, pack)}</pre>}
        <button onClick={() => navigate(4)}>View privacy audit</button></>}
      </section>
      <section hidden={step !== 4}>
        <p className="eyebrow">Step 5 of 5 · Privacy audit</p><h2 tabIndex={-1}>Verify how AI is used</h2>
        <div className="audit-cards"><div className="card"><h3>On this device</h3><p>Household facts, photos, evidence checks, eligibility and action plan.</p><strong>{ledger.filter(e => e.dataClass === 'P' && e.reportedRoute === 'ON_DEVICE' && e.outcome === 'ok').length} successful private local calls</strong></div><div className="card"><h3>Public law</h3><p>Public statutory excerpts and legal comparison only. Live news is disabled.</p><strong>{ledger.filter(e => e.dataClass === 'U' && e.reportedRoute === 'IN_CLOUD' && e.outcome === 'ok').length} successful public cloud calls</strong></div></div>
        <p className="note">{gw ? 'Firebase configured. Routes below are reported by the SDK, not independently verified network traffic.' : 'Rules-only mode. No live model calls have been made.'} A metadata ledger is not a network audit. A blocked cloud-reported private call is an incident to investigate, not proof that no data left the device.</p>
        <div className="card"><h3>Verification status</h3><ul><li>Private model calls: {ledger.some(e=>e.dataClass==='P' && e.reportedRoute==='ON_DEVICE' && e.outcome==='ok') ? 'SDK reports local success' : 'Not demonstrated in this session'}</li><li>Public cloud calls: {ledger.some(e=>e.dataClass==='U' && e.reportedRoute==='IN_CLOUD' && e.outcome==='ok') ? 'SDK reports cloud success' : 'Not demonstrated in this session'}</li><li>Independent network capture: not verified by this application.</li><li>App Check enforcement: verify in Firebase console.</li></ul></div>
        <div className="card"><h3>Public cloud demonstration</h3><p>Send a fixed public excerpt of Article 11.5 to Firebase AI Logic. No household information is supplied. The explanation is advisory and does not change the rules.</p><button disabled={!gw || busy} onClick={()=>{setCloudExplanation(''); void run('Public cloud explanation',async()=>{setCloudExplanation((await gw!.demonstratePublicCloud()).value);}, 'Public cloud response received. Review the SDK-reported route below.');}}>Run public cloud inference</button>{cloudExplanation && <p>{cloudExplanation}</p>}</div><h3>Inference ledger</h3><button disabled={ledger.length===0} onClick={exportLedger}>Export metadata report</button><p>{ledger.length === 0 ? 'No model calls recorded in this session.' : `${ledger.length} recorded gateway calls.`}</p>
        <div className="table-scroll">
        <table><caption className="sr-only">AI gateway call metadata</caption><thead><tr><th>Time</th><th>Prompt</th><th>Class</th><th>Requested</th><th>Reported route</th><th>Outcome</th></tr></thead>
          <tbody>{ledger.map((e) => <tr key={e.id}><td>{e.at.slice(11, 19)}</td><td>{e.promptId} {e.task}</td><td>{e.dataClass}</td><td>{e.requestedMode}</td><td>{e.reportedRoute ?? '—'}</td><td>{e.outcome}</td></tr>)}</tbody></table></div>
      </section>
      </fieldset>
      <footer className="workspace-footer">Rightful 3.1 · Rule pack {pack.version} · {services.loaded.origin === 'bundled' ? 'Bundled rule pack' : services.loaded.origin === 'firestore-cache' ? 'Cached rule pack' : 'Published rule pack'} · Screening only</footer>
    </div>
  );
};

const WhyPanel = ({ services, requirement: q, notes, ready, run, onConfirmException, onClose }: {
  services: Services; requirement: RequirementResult; notes: string; ready: boolean;
  run: (label: string, task: () => Promise<void>) => Promise<void>;
  onConfirmException: (fact: NonNullable<RequirementResult['exception']>['fact']) => void; onClose: () => void;
}) => {
  const gw = services.gateway;
  const source = services.loaded.pack.sources.find((x) => x.id === q.passage.sourceId);
  const [explain, setExplain] = useState('');
  const [judgment, setJudgment] = useState('');
  const [error, setError] = useState('');
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => { panelRef.current?.focus(); }, []);
  const attempt = (f: () => Promise<void>) => run('Model request', async () => { setError(''); try { await f(); } catch { setError('Model request failed. The original legal passage remains available.'); } });
  return (
    <aside ref={panelRef} tabIndex={-1} className="card why" aria-label="Why I'm asking">
      <h3>Why I'm asking: {q.title}</h3>
      <p>{q.plain}</p>
      <p><b>{q.passage.article}</b>: {q.passage.summary}{q.passage.quote && <><br /><i>“{q.passage.quote}”</i></>}
        {source && <> — <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></>}</p>
      {gw && <button onClick={() => attempt(async () => setExplain((await gw.explainPublic(publicFromPassage(q.passage))).value))}>Explain in plain language</button>}
      {explain && <p className="note">{explain}</p>}
      <h4>Evidence provided</h4>
      {q.evidence.provided.length === 0 ? <p className="muted">None yet.</p> : <ul>{q.evidence.provided.map((a) => <li key={a.documentId + a.needId}>{a.explanation}</li>)}</ul>}
      <h4>Still needed</h4>
      {q.missingFacts.length > 0 && <ul>{q.missingFacts.map((f) => <li key={f}>{FACTS[f].question}</li>)}</ul>}
      <ul>{q.evidence.stillNeeded.map((n) => <li key={n.id}>{n.label}</li>)}</ul>
      {q.exception && q.status !== 'MET' && (
        <div>
          <p className="muted">Exception: {q.exception.text}</p>
          <button disabled={!ready || !notes} onClick={() => attempt(async () => {
            const r = await gw!.runPrivate(PROMPTS.requirementJudge, judgeInput(q.exception!.text, notes));
            setJudgment(r.value.verdict === 'MET' ? `The local model thinks an exception may apply (${r.value.factIdsUsed.join('; ')}). Confirm with the family.` : `Still open: ${r.value.missingEvidence}`);
          })}>Check the notes on device</button>
          {judgment && <p className="note">{judgment} {judgment.startsWith('The local') && <button onClick={() => onConfirmException(q.exception!.fact)}>Family confirms</button>}</p>}
        </div>
      )}
      {/* Live news disabled in this release pending third-party HTML review. */}
      
      {error && <p role="alert" className="note">{error}</p>}
      <button onClick={onClose}>Close</button>
    </aside>
  );
};

/** Keep an invalid numeric draft visible, but never let it reach the screening engine. */
const FactField = ({fact,entry,onChange}:{fact:FactKey;entry:FactEntry|undefined;onChange:(value:FactValue|undefined)=>void}) => {
  const spec = FACTS[fact];
  const canonical = entry === undefined ? '' : String(entry.value);
  const [invalidDraft, setInvalidDraft] = useState<string|null>(null);
  useEffect(() => { if (canonical !== '') setInvalidDraft(null); }, [canonical]);
  const id = `fact-${fact}`;
  const change = (raw:string) => {
    const value = spec.type === 'boolean' ? raw === 'true' : spec.type === 'date' ? raw : Number(raw);
    if (!raw) { setInvalidDraft(null); onChange(undefined); return; }
    if (!validFactValue(fact,value)) { setInvalidDraft(raw); onChange(undefined); return; }
    setInvalidDraft(null); onChange(value);
  };
  return <div className="fact"><div><label htmlFor={id}>{spec.label}{spec.unit ? ` (${spec.unit})` : ''}</label><small id={`${id}-help`} className="fact-question">{spec.question}</small></div>
    <div>{spec.type === 'boolean' ? <select id={id} value={canonical} aria-describedby={`${id}-help`} onChange={e=>change(e.target.value)}><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select> :
      <input id={id} type={spec.type==='date'?'date':'number'} value={invalidDraft ?? canonical} min={spec.type==='number'?(fact==='household.adults'?1:0):undefined} max={fact==='applicant.age'?120:undefined} step={spec.type==='number'?(spec.unit==='EUR'||spec.unit==='EUR/month'?'0.01':spec.unit==='years'&&fact!=='applicant.age'?'any':1):undefined} aria-describedby={`${id}-help${invalidDraft!==null?` ${id}-error`:''}`} aria-invalid={invalidDraft!==null || undefined} onChange={e=>change(e.target.value)} />}
      {invalidDraft!==null ? <small id={`${id}-error`} className="field-error">Invalid value. Screening treats this fact as unknown.</small> : entry && <small className="muted">{entry.provenance==='stated'?'Declared by the household':entry.provenance==='confirmed-suggestion'?'Confirmed by the household':'Document fact'}</small>}
    </div></div>;
};
