import { z } from 'zod';
import { isIsoDate } from './dates';
import { DOCUMENT_TYPES } from './documents';
import { EXCEPTION_KEYS, FACT_KEYS, FACTS } from './facts';
import { DERIVED_KEYS, REQUIRED_PARAMETERS } from './derive';
import { validateExpression } from './tri';

export class RulePackError extends Error {
  override name = 'RulePackError';
  constructor(readonly problems: readonly string[]) {
    super(`Invalid rule pack:\n- ${problems.join('\n- ')}`);
  }
}

const logic = z.custom<unknown>((value) => value !== undefined, { message: 'Rule logic is required' });

const passageSchema = z.object({
  sourceId: z.string().min(1),
  article: z.string().min(1),
  summary: z.string().min(1),
  quote: z.string().optional(),
});

const evidenceNeedSchema = z.object({
  id: z.string().min(1),
  fact: z.enum(FACT_KEYS),
  label: z.string().min(1),
  accepts: z.array(z.enum(DOCUMENT_TYPES)).min(1),
  period: z.enum(['PRIOR_CALENDAR_YEAR', 'CURRENT_YEAR_TO_DATE', 'ANY']),
});

const requirementSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  plain: z.string().min(1),
  appliesWhen: logic.optional(),
  rule: logic,
  passage: passageSchema,
  exception: z.object({ fact: z.enum(EXCEPTION_KEYS), text: z.string().min(1) }).optional(),
  evidence: z.array(evidenceNeedSchema),
});

const routeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  passage: passageSchema,
  requirements: z.array(z.string()).min(1),
});

const programSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  officialName: z.string().min(1),
  office: z.string().min(1),
  common: z.array(z.string()),
  routes: z.array(routeSchema).min(1),
});

const scaleSchema = z.object({
  others: z.number().positive(),
  rows: z.array(
    z.object({
      adults: z.number().int().min(1),
      minors: z.number().int().min(0),
      orMore: z.boolean().optional(),
      coefficient: z.number().positive(),
    }),
  ),
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const rulePackSchema = z.object({
  schemaVersion: z.literal(1),
  packId: z.string().regex(/^[a-z0-9-]+$/),
  version: z.string().regex(/^\d{4}\.\d+$/),
  jurisdiction: z.string(),
  publishedAt: isoDate,
  effectiveFrom: isoDate,
  effectiveThrough: isoDate,
  reviewedBy: z.string().min(1),
  sources: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string().min(1),
      url: z.url().refine(u => u.startsWith('https://'), 'Official source must use HTTPS'),
      consolidatedAsOf: z.string(),
      retrievedAt: isoDate,
    }),
  ).min(1),
  parameters: z.record(z.string(), z.number().positive()),
  parameterSources: z.record(z.string(), passageSchema),
  scales: z.object({ annexI: scaleSchema, annexII: scaleSchema }),
  requirements: z.array(requirementSchema).min(1),
  programs: z.array(programSchema).min(1),
  interpretationNotes: z.array(z.string()),
});

export type RulePack = z.infer<typeof rulePackSchema>;
export type Requirement = RulePack['requirements'][number];
export type Program = RulePack['programs'][number];
export type Route = Program['routes'][number];
export type EvidenceNeed = Requirement['evidence'][number];
export type Passage = Requirement['passage'];
export type Scale = RulePack['scales']['annexI'];
export type EvidencePeriod = EvidenceNeed['period'];

const duplicates = (ids: readonly string[]): string[] =>
  [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];

const lintRules = (pack: RulePack): string[] => {
  const types = Object.fromEntries([...FACT_KEYS.map(k=>[k,FACTS[k].type === 'date' ? 'string' : FACTS[k].type]), ...DERIVED_KEYS.map(k=>[k,'number']), ...Object.keys(pack.parameters).map(k=>[`params.${k}`,'number'])]);
  return pack.requirements.flatMap(r => [r.rule,r.appliesWhen].filter(x=>x!==undefined).flatMap(x=>{
    try { if(validateExpression(x,types)!=='boolean') throw Error('Expected boolean rule'); return []; }
    catch(e) { return [`${r.id}: ${e instanceof Error ? e.message : 'Invalid expression'}`]; }
  }));
};

const lintReferences = (pack: RulePack): string[] => {
  const requirementIds = pack.requirements.map((r) => r.id);
  const known = new Set(requirementIds);
  const sourceIds = new Set(pack.sources.map((s) => s.id));
  const routeIds = pack.programs.flatMap((p) => p.routes.map((r) => r.id));
  const passages = [
    ...pack.requirements.map((r) => r.passage),
    ...pack.programs.flatMap((p) => p.routes.map((r) => r.passage)),
    ...Object.values(pack.parameterSources),
  ];
  return [
    ...duplicates(requirementIds).map((id) => `duplicate requirement id "${id}"`),
    ...duplicates(pack.programs.map((p) => p.id)).map((id) => `duplicate program id "${id}"`),
    ...duplicates(routeIds).map((id) => `duplicate route id "${id}"`),
    ...pack.programs.flatMap((program) =>
      [...program.common, ...program.routes.flatMap((route) => route.requirements)]
        .filter((id) => !known.has(id))
        .map((id) => `${program.id}: unknown requirement "${id}"`),
    ),
    ...passages.filter((p) => !sourceIds.has(p.sourceId)).map((p) => `unknown source "${p.sourceId}"`),
    ...REQUIRED_PARAMETERS.filter((key) => pack.parameters[key] === undefined).map((key) => `missing parameter "${key}"`),
  ];
};

/** Validates untrusted JSON (from Firestore or the editor) into a rule pack, or throws RulePackError. */
export const parseRulePack = (json: unknown): RulePack => {
  const parsed = rulePackSchema.safeParse(json);
  if (!parsed.success) {
    throw new RulePackError(parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));
  }
  const problems = [...lintReferences(parsed.data), ...lintRules(parsed.data)];
  if (!isIsoDate(parsed.data.effectiveFrom) || !isIsoDate(parsed.data.effectiveThrough) || parsed.data.effectiveFrom > parsed.data.effectiveThrough || ![parsed.data.effectiveFrom,parsed.data.effectiveThrough].every(d=>d.slice(0,4)===parsed.data.version.split('.')[0])) problems.push('Invalid annual effective dates');
  if (problems.length > 0) throw new RulePackError(problems);
  return parsed.data;
};
