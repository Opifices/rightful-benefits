import type { Evaluation } from '../domain/evaluator';
import { DOCUMENT_LABELS, type DocumentFacts } from '../domain/documents';
import { formatRange } from '../domain/dates';
import type { Profile } from '../domain/facts';
import type { RulePack } from '../domain/pack';
import { calendarCoverage } from '../domain/coverage';

export const EvidencePanel = ({ evaluation, documents, profile, pack, onEdit }: { evaluation: Evaluation; documents: readonly DocumentFacts[]; profile: Profile; pack: RulePack; onEdit: () => void }) => {
  const imv = evaluation.programs.find(p => p.id === 'imv');
  const general = imv?.routes.find(r => r.id === 'imv.general');
  const alternative = imv?.routes.find(r => r.id === 'imv.worsened');
  const prior = general?.requirements.find(q => q.id === 'imv.income.priorYear');
  const current = alternative?.requirements.find(q => q.id === 'imv.income.currentYear');
  const mismatch = documents.some(d => prior?.evidence.provided.some(a => a.documentId === d.id && a.verdict === 'WRONG_PERIOD') && current?.evidence.provided.some(a => a.documentId === d.id && ['PARTIAL', 'COVERS'].includes(a.verdict)));
  const openAlternative = alternative && alternative.verdict !== 'UNLIKELY_BY_RULE';
  const alternatePass = general?.verdict === 'UNLIKELY_BY_RULE' && alternative?.verdict === 'LIKELY';
  const generalPass = general?.verdict === 'LIKELY';
  return <>
    <div className="insight"><p className="eyebrow">What we found</p><h3>{alternatePass ? 'The current-year route passes preliminary screening.' : mismatch ? 'The document covers a different period.' : generalPass ? 'The general route passes preliminary screening.' : documents.length ? 'Evidence is not the same as eligibility.' : 'Start with the facts you know.'}</h3>
      <p>{alternatePass ? 'Based on independently declared household facts, the general route does not pass, but Article 11.5 does. This is not an entitlement decision; official review and evidence are still required.' : generalPass && !mismatch ? 'The confirmed facts pass the general route in this rule pack. Review the evidence and official requirements before applying.' : mismatch ? (openAlternative ? 'The general route needs last year’s income. This document may support the current-year route (Article 11.5), whose status is shown below.' : 'This document may support the current-year income requirement, but another rule currently prevents this route from passing the screening.') : 'A missing fact stays pending. Review the evidence and the legal pathways below before drawing a conclusion.'}</p>
      {mismatch && <p><strong>Next:</strong> confirm countable household income for the required periods; a payslip alone cannot establish it.</p>}
    </div>
    <div className="route-overview">{[general, alternative].filter(r => r !== undefined).map(r => <div className="card" key={r.id}><p className="eyebrow">{r.passage.article}</p><h3>{r.title}</h3><strong className={`v-${r.verdict}`}>{r.verdict === 'LIKELY' ? 'Passes preliminary screening' : r.verdict === 'PENDING' ? 'More information needed' : 'Not met by rule'}</strong><p>{r.requirements.filter(q => q.status === 'PENDING').length} pending · {r.requirements.filter(q => q.status === 'NOT_MET_BY_RULE').length} not met</p></div>)}</div>
    <h3 className="section-label">Calendar coverage</h3>
    <p>How much of each required period is represented by accepted document types? Overlapping dates count once. This does not establish income or entitlement.</p>
    <div className="route-overview">{[{id:'imv.income.priorYear',label:'Prior calendar year'},{id:'imv.income.currentYear',label:'Current year to date'}].map(({id,label})=>{
      const need=pack.requirements.find(q=>q.id===id)?.evidence.find(n=>n.period!=='ANY');
      const c=need && calendarCoverage(need,documents,evaluation.applicationDate); if(!c) return null;
      return <div className="card coverage" key={id}><h4>{label}</h4><small>{formatRange(c.required)}</small><div className="coverage-value"><strong>{c.coveredDays}</strong> / {c.totalDays} days</div><progress aria-label={label+' calendar coverage'} value={c.coveredDays} max={c.totalDays}/><p>{c.gaps.length ? `${c.totalDays-c.coveredDays} days outside supplied periods` : 'Full calendar coverage · verify contents separately'}</p><details><summary>See uncovered dates ({c.gaps.length})</summary>{c.gaps.length ? <ul>{c.gaps.map(g=><li key={g.start}>{formatRange(g)}</li>)}</ul> : <p>No calendar gap.</p>}</details></div>;
    })}</div>
    <h3 className="section-label">What each document covers</h3>
    {documents.length === 0 && <p className="muted">No documents confirmed yet.</p>}
    {documents.map(d => <article className="card evidence-card" key={d.id}><div className="evidence-heading"><div><p className="eyebrow">Confirmed document facts</p><h3>{DOCUMENT_LABELS[d.type]}</h3><p>{formatRange({start:d.periodStart,end:d.periodEnd})}</p></div><strong>{d.amount === null ? 'Amount unknown' : `€${d.amount.toLocaleString('en-IE')}`}</strong></div>
      <div className="evidence-columns">{[{q:prior,label:'Prior calendar year'},{q:current,label:'Current year to date'}].map(({q,label}) => {const a=q?.evidence.provided.find(x=>x.documentId===d.id); return <div key={label}><h4>{label}</h4><strong className={a?.verdict === 'WRONG_PERIOD' || a?.verdict === 'INVALID_DOCUMENT' ? 's-NOT_MET_BY_RULE' : 's-PENDING'}>{a?.verdict === 'COVERS' ? 'Period covered · verify content' : a?.verdict === 'PARTIAL' ? 'Partial period' : a?.verdict === 'WRONG_PERIOD' ? 'Wrong period' : a?.verdict === 'INVALID_DOCUMENT' ? 'Invalid document' : 'Not accepted / not assessed'}</strong><p>{a?.explanation ?? 'No matching income evidence in this rule pack.'}</p></div>;})}</div>
      <small>Document type and dates are checked, not authenticity or legal sufficiency. No amount is automatically transferred to household income.</small>
    </article>)}
    <div className="card"><h3>Household income declarations</h3><p>Prior calendar year: <strong>{profile['income.priorYearAnnual'] ? 'Declared' : 'Not determined'}</strong> · Current-year monthly average: <strong>{profile['income.currentYearMonthlyAverage'] ? 'Declared' : 'Not determined'}</strong></p><button onClick={onEdit}>Review household income</button></div>
  </>;
};
