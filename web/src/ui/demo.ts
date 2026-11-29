import type { DocumentFacts } from '../domain/documents';
import type { Profile } from '../domain/facts';

/** Synthetic case only. María is fictional. */
export const demoProfile = (): Profile => {
  const s = (value: number | boolean | string) => ({ value, provenance: 'stated' as const });
  return {
    'applicant.age': s(34), 'applicant.residenceYears': s(5), 'household.adults': s(1), 'household.minors': s(2),
    'household.singleParent': s(true), 'household.unitMonths': s(36), 'household.companyAdministrator': s(false),
    'household.legalUnitConfirmed': s(true), 'household.residenceConfirmed': s(true), 'household.disability65': s(false), 'household.singleParentConfirmed': s(true),
    'assets.priorYearNet': s(1200), 'assets.priorYearNonCorporate': s(1200), 'income.worsenedThisYear': s(true), 'income.currentYearAdjustedConfirmed': s(true),
    'application.date': s('2026-11-21'),
  };
};
export const demoPayslip: DocumentFacts = { id: 'demo-payslip', type: 'payslip', periodStart: '2026-10-01', periodEnd: '2026-10-31', amount: 890, issuer: 'Limpiezas Ficticias S.L.' };
export const demoNotes = 'I am María, 34, raising my two children alone in Madrid. I lost my full-time job in March and now work part time.';
