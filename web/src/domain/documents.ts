export const DOCUMENT_TYPES = [
  'payslip',
  'tax_return',
  'income_certificate',
  'pension_statement',
  'sworn_statement',
  'bank_statement',
  'residence_certificate',
  'padron_certificate',
  'id_document',
  'other',
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_LABELS: Record<DocumentType, string> = {
  payslip: 'payslip',
  tax_return: 'tax return',
  income_certificate: 'income certificate',
  pension_statement: 'pension statement',
  sworn_statement: 'sworn statement',
  bank_statement: 'bank statement',
  residence_certificate: 'residence certificate',
  padron_certificate: 'municipal registration certificate (padrón)',
  id_document: 'identity document',
  other: 'document',
};

/** Facts read from one document and confirmed by the family. The image itself is not kept. */
export type DocumentFacts = {
  id: string;
  type: DocumentType;
  /** ISO dates, inclusive. */
  periodStart: string;
  periodEnd: string;
  amount: number | null;
  issuer: string | null;
};
