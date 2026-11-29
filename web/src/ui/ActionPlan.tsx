import type { Evaluation } from '../domain/evaluator';
import { FACTS, type FactKey } from '../domain/facts';
import type { RulePack } from '../domain/pack';

export const ActionPlan = ({ evaluation, pack, onFact }: { evaluation: Evaluation; pack: RulePack; onFact: (key: FactKey) => void }) => {
  const source = (id: string) => pack.sources.find(s => s.id === id);
  return <div className="action-plan">
    {evaluation.programs.map(p => <article key={p.id} className="card"><h3>{p.name} ({p.id.toUpperCase()})</h3><p className="muted">{p.officialName}</p>
      {p.routes.map(r => <details key={r.id} open={r.id === p.bestRouteId}>
        <summary>{r.title} · <span className={`v-${r.verdict}`}>{r.verdict === 'PENDING' ? 'Needs information' : r.verdict === 'LIKELY' ? 'Passes preliminary screening' : 'Rule not met'}</span></summary>
        <p><small>{r.passage.article} · {r.id === p.bestRouteId && r.verdict !== 'UNLIKELY_BY_RULE' ? 'Suggested starting point' : 'Pathway to review'}</small></p>
        {r.requirements.filter(q=>!q.notApplicable && (q.status !== 'MET' || q.evidence.stillNeeded.length)).map(q => {const s=source(q.passage.sourceId);return <div className="action-item" key={q.id}>
          <h4>{q.title} <small className={`s-${q.status}`}>{q.status === 'PENDING' ? 'Pending' : q.status === 'MET' ? 'Fact passes; evidence to review' : 'Not met by rule'}</small></h4>
          <p>{q.plain}</p>
          {q.status==='NOT_MET_BY_RULE' && <p>Check whether the declared facts are correct or an exception applies. You may still apply.</p>}
          {q.missingFacts.map(f=><button className="fact-link" key={f} onClick={()=>onFact(f)}>{FACTS[f].question} →</button>)}
          {!!q.evidence.stillNeeded.length && <ul>{q.evidence.stillNeeded.map(n=><li key={n.id}>{n.label}</li>)}</ul>}
          {s && <a href={s.url} target="_blank" rel="noreferrer">{q.passage.article} · {s.title}</a>}
        </div>;})}
        {!r.requirements.some(q=>!q.notApplicable && (q.status!=='MET' || q.evidence.stillNeeded.length)) && <p>No open rule or document-type gap found in this screening. Official review is still required.</p>}
      </details>)}
      <p><strong>Where:</strong> {p.office}</p>
    </article>)}
    <p><a href="https://imv.seg-social.es/" target="_blank" rel="noreferrer">Official IMV information and simulator</a></p>
    <details className="card"><summary>Rule pack scope and interpretation notes</summary><p>{pack.packId} · {pack.version} · {pack.publishedAt}</p><ul>{pack.interpretationNotes.map((n,i)=><li key={i}>{n}</li>)}</ul><p>Technical screening only; not a legal review or official determination.</p></details>
  </div>;
};
