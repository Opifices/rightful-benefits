import { z } from 'zod';
import { DOCUMENT_TYPES } from '../domain/documents';
import type { FactKey, FactValue } from '../domain/facts';
import type { ModelPart } from './backend';

/**
 * Prompt catalog P-01 to P-07. Private prompts (class P) run only on the device; public
 * prompts (class U) are built by the gateway from public text and fixed templates.
 */
export type PromptId = 'P-01' | 'P-02' | 'P-03' | 'P-04' | 'P-05' | 'P-06' | 'P-07';

type PromptDefinition<T> = {
  id: PromptId;
  version: string;
  task: string;
  system: string;
  jsonSchema?: Record<string, unknown>;
  parse: (text: string) => T;
};

export type PrivatePrompt<T> = PromptDefinition<T> & { dataClass: 'P' };
export type PublicPrompt<T> = PromptDefinition<T> & { dataClass: 'U' };

const jsonSchemaOf = (schema: z.ZodType): Record<string, unknown> => {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  return rest;
};

const stripFences = (text: string): string => text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');

const jsonOutput = <T>(schema: z.ZodType<T>) => ({
  jsonSchema: jsonSchemaOf(schema),
  parse: (text: string): T => schema.parse(JSON.parse(stripFences(text))),
});

const textOutput = (maxWords: number) => ({
  parse: (text: string): string => {
    const trimmed = text.trim();
    const words = trimmed.split(/\s+/).filter(Boolean).length;
    if (words === 0 || words > maxWords) throw new Error(`Expected 1 to ${maxWords} words, got ${words}`);
    return trimmed;
  },
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount = z.number().min(0).max(10_000_000).nullable();

export const intakeSchema = z.object({
  applicantAge: z.number().int().min(0).max(120).nullable(),
  adults: z.number().int().min(1).max(20).nullable(),
  minors: z.number().int().min(0).max(20).nullable(),
  singleParent: z.boolean().nullable(),
  residenceYears: z.number().min(0).max(100).nullable(),
  householdMonths: z.number().min(0).max(1200).nullable(),
});
export type IntakeExtraction = z.infer<typeof intakeSchema>;

export const payslipSchema = z.object({
  documentType: z.enum(DOCUMENT_TYPES),
  periodStart: isoDate.nullable(),
  periodEnd: isoDate.nullable(),
  amount,
  issuer: z.string().max(120).nullable(),
});
export type PayslipExtraction = z.infer<typeof payslipSchema>;

/** No failure value exists: the model can confirm or say what is missing, never exclude (R5). */
export const judgmentSchema = z.object({
  verdict: z.enum(['MET', 'PENDING']),
  factIdsUsed: z.array(z.string().max(80)).max(10),
  missingEvidence: z.string().max(300),
});
export type Judgment = z.infer<typeof judgmentSchema>;

export const ruleDiffSchema = z.object({
  unchanged: z.boolean(),
  changes: z.array(z.object({
    article: z.string().max(80),
    kind: z.enum(['added', 'removed', 'modified']),
    before: z.string().max(4000),
    after: z.string().max(4000),
    summary: z.string().max(400),
  })).max(50),
});
export type RuleDiff = z.infer<typeof ruleDiffSchema>;

export const PROMPTS = {
  intakeExtract: {
    id: 'P-01', version: '1.2.0', task: 'intake.extract', dataClass: 'P',
    system: 'You turn a short description of a household in Spain into JSON. Use only facts stated in the text. Use null for anything not stated; never guess. Do not extract income, savings, debts or other financial amounts. Statutory amounts must be entered independently. "minors" counts children under 18.',
    ...jsonOutput(intakeSchema),
  },
  payslipExtract: {
    id: 'P-02', version: '1.1.0', task: 'payslip.extract', dataClass: 'P',
    system: 'You read one photo of a Spanish document (usually a nómina, a payslip). Return JSON with the document type, the first and last day of the period it covers (YYYY-MM-DD), the net amount received in euros (líquido a percibir), and the issuer (employer or body). Only report values visible in the image; use null when a value is not visible.',
    ...jsonOutput(payslipSchema),
  },
  requirementJudge: {
    id: 'P-03', version: '1.0.0', task: 'requirement.judge', dataClass: 'P',
    system: 'You check whether a legal exception clearly applies to a household, using only the notes given. Answer MET only if the notes clearly state a circumstance listed in the exception text; otherwise answer PENDING and say what evidence would settle it. List the phrases of the notes you relied on in factIdsUsed. You cannot rule anyone out.',
    ...jsonOutput(judgmentSchema),
  },
  nextStepSheet: {
    id: 'P-04', version: '1.0.0', task: 'nextstep.sheet', dataClass: 'P',
    system: 'Rewrite the next-step summary below in plain English for the family (CEFR B1), in at most 150 words. Keep official program names as written. Do not add facts, amounts, dates or promises that are not in the summary.',
    ...textOutput(150),
  },
  passageExplain: {
    id: 'P-05', version: '1.0.0', task: 'passage.explain', dataClass: 'U',
    system: 'Explain this passage of Spanish law in plain English (CEFR B1), in at most 80 words. Keep legal terms in Spanish in brackets. Do not give advice and do not say whether anyone qualifies.',
    ...textOutput(80),
  },
  ruleDiff: {
    id: 'P-06', version: '1.1.0', task: 'rule.compare', dataClass: 'U',
    system: 'Compare two public Spanish legal excerpts in English. If they concern different provisions rather than versions of the same provision, describe their difference without claiming a legislative amendment; use modified as a comparison label only. Quote the original text before and after. If genuinely equivalent, set unchanged to true. A human must review the output.',
    ...jsonOutput(ruleDiffSchema),
  },
  ruleNews: {
    id: 'P-07', version: '1.1.0', task: 'rule.news', dataClass: 'U',
    system: 'Answer briefly in English with recent, official information found with Google Search. Say when nothing recent was found.',
    ...textOutput(250),
  },
} as const satisfies {
  intakeExtract: PrivatePrompt<IntakeExtraction>;
  payslipExtract: PrivatePrompt<PayslipExtraction>;
  requirementJudge: PrivatePrompt<Judgment>;
  nextStepSheet: PrivatePrompt<string>;
  passageExplain: PublicPrompt<string>;
  ruleDiff: PublicPrompt<RuleDiff>;
  ruleNews: PublicPrompt<string>;
};

export const intakeInput = (description: string): ModelPart[] => [
  { type: 'text', text: `Household description:\n"""\n${description.slice(0, 1500)}\n"""` },
];

export const payslipInput = (mimeType: 'image/jpeg' | 'image/png', base64: string): ModelPart[] => [
  { type: 'text', text: 'Read this document.' },
  { type: 'image', mimeType, base64 },
];

export const judgeInput = (exceptionText: string, notes: string): ModelPart[] => [
  { type: 'text', text: `Exception text (official):\n${exceptionText}\n\nNotes about the household:\n"""\n${notes.slice(0, 1500)}\n"""` },
];

export const sheetInput = (summary: string): ModelPart[] => [{ type: 'text', text: `Summary:\n${summary}` }];

/** Facts the description stated, ready for the family to confirm one by one. */
export const intakeToFacts = (extraction: IntakeExtraction): Array<{ fact: FactKey; value: FactValue }> => {
  const mapping: Array<[FactKey, number | boolean | null]> = [
    ['applicant.age', extraction.applicantAge],
    ['household.adults', extraction.adults],
    ['household.minors', extraction.minors],
    ['household.singleParent', extraction.singleParent],
    ['applicant.residenceYears', extraction.residenceYears],
    ['household.unitMonths', extraction.householdMonths],
  ];
  return mapping.flatMap(([fact, value]) => (value === null ? [] : [{ fact, value }]));
};
