import type { FactKey } from './facts';
import { DOCUMENT_LABELS, DOCUMENT_TYPES, type DocumentFacts } from './documents';
import type { EvidenceNeed, EvidencePeriod } from './pack';
import { formatRange, yearOf, isIsoDate, type DateRange } from './dates';

/**
 * Compares what a document can prove (its type and the period it covers) with what a
 * requirement needs. A payslip can be read perfectly and still cover the wrong period.
 */
export type EvidenceVerdict = 'COVERS' | 'PARTIAL' | 'WRONG_PERIOD' | 'WRONG_TYPE' | 'INVALID_DOCUMENT';

export type DocumentAssessment = {
  documentId: string;
  needId: string;
  verdict: EvidenceVerdict;
  explanation: string;
};

export const requiredPeriod = (period: EvidencePeriod, applicationDate: string): DateRange | null => {
  const year = yearOf(applicationDate);
  switch (period) {
    case 'PRIOR_CALENDAR_YEAR': return { start: `${year - 1}-01-01`, end: `${year - 1}-12-31` };
    case 'CURRENT_YEAR_TO_DATE': return { start: `${year}-01-01`, end: applicationDate };
    case 'ANY': return null;
  }
};

const article = (label: string): string => (/^[aeiou]/i.test(label) ? 'An' : 'A');

export const assessDocument = (need: EvidenceNeed, doc: DocumentFacts, applicationDate: string): DocumentAssessment => {
  const label = DOCUMENT_LABELS[doc.type];
  const base = { documentId: doc.id, needId: need.id };
  if (!validDocument(doc) || !isIsoDate(applicationDate) || doc.periodEnd > applicationDate) return { ...base, verdict: 'INVALID_DOCUMENT', explanation: 'Check the document dates and amount. A period ending after the application date cannot establish past income.' };
  if (!need.accepts.includes(doc.type)) {
    return { ...base, verdict: 'WRONG_TYPE', explanation: `${article(label)} ${label} is not accepted as proof for this requirement.` };
  }
  const covered = formatRange({ start: doc.periodStart, end: doc.periodEnd });
  const required = requiredPeriod(need.period, applicationDate);
  if (!required) {
    return { ...base, verdict: 'COVERS', explanation: `This ${label} is an accepted document type for this requirement. Its contents still need review.` };
  }
  const wanted = formatRange(required);
  const overlaps = doc.periodStart <= required.end && doc.periodEnd >= required.start;
  if (!overlaps) {
    return {
      ...base,
      verdict: 'WRONG_PERIOD',
      explanation: `This ${label} covers ${covered}. This requirement looks at ${wanted}, so it cannot prove it.`,
    };
  }
  if (doc.periodStart <= required.start && doc.periodEnd >= required.end) {
    return { ...base, verdict: 'COVERS', explanation: `This ${label} covers ${wanted}.` };
  }
  return {
    ...base,
    verdict: 'PARTIAL',
    explanation: `This ${label} covers ${covered}, part of ${wanted}. It may contribute evidence; the contents still need review.`,
  };
};

export type FactSuggestion = {
  fact: FactKey;
  value: number;
  documentIds: string[];
  explanation: string;
};

/** Reject malformed periods and amounts before evaluation or confirmation. */
export const validDocument = (d: DocumentFacts): boolean =>
  typeof d.id === 'string' && d.id.length > 0 && DOCUMENT_TYPES.includes(d.type) && (d.issuer === null || typeof d.issuer === 'string') &&
  isIsoDate(d.periodStart) && isIsoDate(d.periodEnd) && d.periodStart <= d.periodEnd &&
  (d.amount === null || (Number.isFinite(d.amount) && d.amount >= 0 && d.amount <= 10_000_000 && Math.abs(d.amount * 100 - Math.round(d.amount * 100)) < 0.000001));

/** A net payslip cannot establish countable household income. Even complete monthly
 * coverage may omit other household members or statutory adjustments. No extrapolation.
 * Annual certificates are evidence, not automatically a legally countable total either.
 */
export const suggestFactsFromDocuments = (_docs: readonly DocumentFacts[], _applicationDate: string): FactSuggestion[] => [];
