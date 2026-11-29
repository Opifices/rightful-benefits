import packJson from '../../../shared/rule-packs/es-ley-19-2021.2026.2.json';
import { parseRulePack } from '../domain/pack';
import type { Profile, FactKey, FactValue } from '../domain/facts';
import type { DocumentFacts } from '../domain/documents';

export const pack = parseRulePack(packJson);

export const stated = (values: Partial<Record<FactKey, FactValue>>): Profile =>
  Object.fromEntries(
    Object.entries({'application.date': '2026-11-21', ...values}).map(([key, value]) => [key, { value, provenance: 'stated' }]),
  );

/** María: synthetic single mother of two in Madrid; lost her full-time job in March 2026. */
export const mariaFacts = {
  'applicant.age': 34,
  'applicant.residenceYears': 5,
  'household.adults': 1,
  'household.minors': 2,
  'household.singleParent': true,
  'household.unitMonths': 36,
  'household.companyAdministrator': false,
  'household.legalUnitConfirmed': true, 'household.residenceConfirmed': true, 'household.disability65': false, 'household.singleParentConfirmed': true,
  'assets.priorYearNet': 1200, 'assets.priorYearNonCorporate': 1200, 'income.worsenedThisYear': true, 'income.currentYearAdjustedConfirmed': true,
  'assets.grossExcludingHome': 1200,
  'assets.debts': 0,
  'application.date': '2026-11-21',
} satisfies Partial<Record<FactKey, FactValue>>;

export const octoberPayslip: DocumentFacts = {
  id: 'doc-payslip-2026-10',
  type: 'payslip',
  periodStart: '2026-10-01',
  periodEnd: '2026-10-31',
  amount: 890,
  issuer: 'Limpiezas Ficticias S.L.',
};

export const taxReturn2025: DocumentFacts = {
  id: 'doc-tax-2025',
  type: 'tax_return',
  periodStart: '2025-01-01',
  periodEnd: '2025-12-31',
  amount: 21000,
  issuer: 'Agencia Tributaria',
};
