import { isFactKey, type ExceptionKey, type FactKey, type Profile } from './facts';
import type { DocumentFacts } from './documents';
import type { EvidenceNeed, Passage, Program, Requirement, RulePack } from './pack';
import { DERIVED_DEPENDENCIES, deriveFacts, type DerivedKey, type EngineData } from './derive';
import { collectVars, evaluateTri, type Tri } from './tri';
import { calendarCoverage } from './coverage';
import { assessDocument, type DocumentAssessment } from './evidence';
import { validatedProfile, supportsApplicationDate } from './inputValidation';
import { isIsoDate, todayIso } from './dates';

export type Status = 'MET' | 'PENDING' | 'NOT_MET_BY_RULE';
export type Verdict = 'LIKELY' | 'PENDING' | 'UNLIKELY_BY_RULE';

export type RequirementResult = {
  id: string;
  title: string;
  plain: string;
  status: Status;
  notApplicable: boolean;
  /** Facts the family can answer to move a pending requirement. */
  missingFacts: FactKey[];
  /** Facts the rule read, for "Why I'm asking". */
  factsUsed: FactKey[];
  passage: Passage;
  exception?: { fact: ExceptionKey; text: string };
  evidence: { provided: DocumentAssessment[]; stillNeeded: EvidenceNeed[] };
};

export type RouteResult = { id: string; title: string; passage: Passage; verdict: Verdict; requirements: RequirementResult[] };

export type ProgramResult = {
  id: string;
  name: string;
  officialName: string;
  office: string;
  verdict: Verdict;
  bestRouteId: string;
  routes: RouteResult[];
};

export type Evaluation = { packId: string; packVersion: string; applicationDate: string; blockedReason?: string; programs: ProgramResult[] };

const isDerivedKey = (name: string): name is DerivedKey => Object.hasOwn(DERIVED_DEPENDENCIES, name);

/** Map rule variables to the facts behind them; parameters are never asked. */
const underlyingFacts = (vars: readonly string[]): FactKey[] => [
  ...new Set(vars.flatMap((name): FactKey[] => {
    if (isFactKey(name)) return [name];
    if (isDerivedKey(name)) return [...DERIVED_DEPENDENCIES[name]];
    return [];
  })),
];

const missingFrom = (result: Tri, profile: Profile): FactKey[] =>
  result.known ? [] : underlyingFacts(result.missing).filter((fact) => profile[fact] === undefined);

const assessEvidence = (requirement: Requirement, documents: readonly DocumentFacts[], applicationDate: string) => {
  const provided = requirement.evidence.flatMap((need) =>
    documents.map((doc) => assessDocument(need, doc, applicationDate)).filter((a) => a.verdict !== 'WRONG_TYPE'),
  );
  const stillNeeded = requirement.evidence.filter(need => !provided.some(a=>a.needId===need.id && a.verdict==='COVERS')).map(need=>{
    const coverage=calendarCoverage(need,documents,applicationDate);
    return coverage && coverage.coveredDays===coverage.totalDays ? {...need,label:`Review combined documents: full calendar coverage, contents and household completeness not verified (${need.label})`} : need;
  });
  return { provided, stillNeeded };
};

const decideStatus = (applies: Tri, rule: Tri): { status: Status; notApplicable: boolean; pendingOn: Tri[] } => {
  if (applies.known && !applies.value) return { status: 'MET', notApplicable: true, pendingOn: [] };
  if (rule.known && rule.value === true) return { status: 'MET', notApplicable: false, pendingOn: [] };
  if (!rule.known) return { status: 'PENDING', notApplicable: false, pendingOn: [rule, applies] };
  // The rule fails. That is final only when we know the requirement applies.
  if (applies.known) return { status: 'NOT_MET_BY_RULE', notApplicable: false, pendingOn: [] };
  return { status: 'PENDING', notApplicable: false, pendingOn: [applies] };
};

const evaluateRequirement = (
  requirement: Requirement,
  data: EngineData,
  profile: Profile,
  documents: readonly DocumentFacts[],
  applicationDate: string,
): RequirementResult => {
  let applies: Tri, rule: Tri;
  try {
    applies = requirement.appliesWhen === undefined ? { known: true, value: true } : evaluateTri(requirement.appliesWhen, data);
    rule = evaluateTri(requirement.rule, data);
    if ((applies.known && typeof applies.value !== 'boolean') || (rule.known && typeof rule.value !== 'boolean')) throw Error('Non-boolean rule');
  } catch {
    return { id:requirement.id,title:requirement.title,plain:'Rule evaluation could not be verified. Refer to the official source; no conclusion is issued.',status:'PENDING',notApplicable:false,missingFacts:[],factsUsed:[],passage:requirement.passage,evidence:{provided:[],stillNeeded:[]} };
  }
  let { status, notApplicable, pendingOn } = decideStatus(applies, rule);
  const reviewGate = ['common.unitReviewed','common.allResidence','common.individualStatus','common.independence30','imv.worsened.adjusted','imv.singleParentReviewed'].includes(requirement.id);
  if (reviewGate && status === 'NOT_MET_BY_RULE') status = 'PENDING';
  const vars = [...collectVars(requirement.rule), ...collectVars(requirement.appliesWhen)];
  return {
    id: requirement.id,
    title: requirement.title,
    plain: requirement.plain,
    status,
    notApplicable,
    missingFacts: [...new Set([...pendingOn.flatMap((tri) => missingFrom(tri, profile)), ...(reviewGate && status === 'PENDING' ? underlyingFacts(collectVars(requirement.rule)) : [])])],
    factsUsed: underlyingFacts(vars).filter((fact) => profile[fact] !== undefined),
    passage: requirement.passage,
    ...(requirement.exception ? { exception: requirement.exception } : {}),
    evidence: notApplicable ? {provided: [], stillNeeded: []} : assessEvidence(requirement, documents, applicationDate),
  };
};

const routeVerdict = (requirements: readonly RequirementResult[]): Verdict => {
  if (requirements.some((r) => r.status === 'NOT_MET_BY_RULE')) return 'UNLIKELY_BY_RULE';
  if (requirements.some((r) => r.status === 'PENDING')) return 'PENDING';
  return 'LIKELY';
};

const RANK: Record<Verdict, number> = { LIKELY: 2, PENDING: 1, UNLIKELY_BY_RULE: 0 };

const evaluateProgram = (program: Program, byId: (id: string) => RequirementResult): ProgramResult => {
  const routes = program.routes.map((route) => {
    const ids = [...new Set([...program.common, ...route.requirements])];
    const requirements = ids.map(byId);
    return { id: route.id, title: route.title, passage: route.passage, verdict: routeVerdict(requirements), requirements };
  });
  const best = routes.reduce((a, b) => (RANK[b.verdict] > RANK[a.verdict] ? b : a));
  return {
    id: program.id,
    name: program.name,
    officialName: program.officialName,
    office: program.office,
    verdict: best.verdict,
    bestRouteId: best.id,
    routes,
  };
};

/**
 * Deterministic evaluation of confirmed facts. Only rules can fail a requirement, and only
 * when every fact involved is known; anything uncertain is pending.
 */
export const evaluate = (pack: RulePack, profile: Profile, documents: readonly DocumentFacts[]): Evaluation => {
  profile = validatedProfile(profile);
  const data = deriveFacts(pack, profile);
  const dateValue = profile['application.date']?.value;
  const applicationDate = isIsoDate(dateValue) ? dateValue : todayIso();
  const results = new Map(
    pack.requirements.map((r) => [r.id, evaluateRequirement(r, data, profile, documents, applicationDate)]),
  );
  const byId = (id: string): RequirementResult => {
    const result = results.get(id);
    if (!result) throw new Error(`Requirement ${id} missing from a validated pack`);
    return result;
  };
  return {
    packId: pack.packId,
    packVersion: pack.version,
    applicationDate,
    ...(!supportsApplicationDate(pack,dateValue) ? {blockedReason: 'Application date is missing or outside the rule-pack year.'} : {}),
    programs: pack.programs.map((program) => evaluateProgram(program, byId)).map((p): ProgramResult=>supportsApplicationDate(pack,dateValue) ? p : {...p, verdict: 'PENDING', routes:p.routes.map(r=>({...r,verdict:'PENDING',requirements:r.requirements.map(q=>({...q,status:'PENDING',notApplicable:false,missingFacts:['application.date'],evidence:{provided:[],stillNeeded:[]}}))}))}),
  };
};
