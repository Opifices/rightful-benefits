import { describe, expect, it } from 'vitest';
import { evaluate, type RequirementResult } from './evaluator';
import { mariaFacts, octoberPayslip, pack, stated, taxReturn2025 } from '../test/fixtures';

const requirement = (evaluation: ReturnType<typeof evaluate>, routeId: string, id: string): RequirementResult => {
  const route = evaluation.programs.flatMap((p) => p.routes).find((r) => r.id === routeId);
  const result = route?.requirements.find((r) => r.id === id);
  if (!result) throw new Error(`missing ${routeId}/${id}`);
  return result;
};

describe('evaluate', () => {
  it('María with only an October payslip: last year\'s income stays pending, with the reason', () => {
    const evaluation = evaluate(pack, stated(mariaFacts), [octoberPayslip]);
    const income = requirement(evaluation, 'imv.general', 'imv.income.priorYear');
    expect(income.status).toBe('PENDING');
    expect(income.missingFacts).toEqual(['income.priorYearAnnual']);
    expect(income.evidence.provided).toEqual([expect.objectContaining({ documentId: octoberPayslip.id, verdict: 'WRONG_PERIOD' })]);
    expect(income.evidence.stillNeeded.map((n) => n.id)).toEqual(['income-prior-year']);
  });

  it('the payslip supports the art. 11.5 route once its amount is confirmed', () => {
    const profile = stated({ ...mariaFacts, 'income.currentYearMonthlyAverage': 890 });
    const evaluation = evaluate(pack, profile, [octoberPayslip]);
    expect(requirement(evaluation, 'imv.worsened', 'imv.income.currentYear').status).toBe('MET');
    expect(requirement(evaluation, 'imv.worsened', 'imv.annexIV.income').status).toBe('PENDING');
  });

  it('with 2025 income known, the general route fails by rule and the worsened route makes IMV likely', () => {
    const profile = stated({ ...mariaFacts, 'income.currentYearMonthlyAverage': 890, 'income.priorYearAnnual': 21000 });
    const evaluation = evaluate(pack, profile, [octoberPayslip, taxReturn2025]);
    const imv = evaluation.programs.find((p) => p.id === 'imv');
    expect(imv?.routes.find((r) => r.id === 'imv.general')?.verdict).toBe('UNLIKELY_BY_RULE');
    expect(imv?.verdict).toBe('LIKELY');
    expect(imv?.bestRouteId).toBe('imv.worsened');
    expect(evaluation.programs.find((p) => p.id === 'capi')?.verdict).toBe('LIKELY');
  });

  it('an applicant aged 20 who lives alone stays pending until the age exception is answered', () => {
    const profile = stated({ 'applicant.age': 20, 'household.adults': 1, 'household.minors': 0 });
    const result = requirement(evaluate(pack, profile, []), 'imv.general', 'common.age');
    expect(result.status).toBe('PENDING');
    expect(result.missingFacts).toEqual(['exceptions.age']);
  });

  it('fails by rule only when every fact involved is known', () => {
    const profile = stated({ 'applicant.age': 20, 'household.adults': 1, 'household.minors': 0, 'exceptions.age': false });
    expect(requirement(evaluate(pack, profile, []), 'imv.general', 'common.age').status).toBe('NOT_MET_BY_RULE');
  });

  it('an adult of 20 raising children meets the age requirement', () => {
    const profile = stated({ 'applicant.age': 20, 'household.adults': 1, 'household.minors': 1 });
    expect(requirement(evaluate(pack, profile, []), 'imv.general', 'common.age').status).toBe('MET');
  });

  it('a requirement whose condition does not apply is met and marked not applicable', () => {
    const result = requirement(evaluate(pack, stated(mariaFacts), []), 'imv.general', 'common.independence');
    expect(result.status).toBe('MET');
    expect(result.notApplicable).toBe(true);
  });

  it('when it is unknown whether a requirement applies, a failing rule is pending, not failed', () => {
    const profile = stated({ 'applicant.age': 25, 'applicant.independentYears': 0, 'applicant.socialSecurityMonths': 0, 'exceptions.independence': false });
    const result = requirement(evaluate(pack, profile, []), 'imv.general', 'common.independence');
    expect(result.status).toBe('PENDING');
    expect(result.missingFacts).toEqual(expect.arrayContaining(['household.adults', 'household.minors']));
  });

  it('reports underlying facts, not derived values, as missing', () => {
    const result = requirement(evaluate(pack, stated({}), []), 'imv.general', 'imv.income.priorYear');
    expect(result.missingFacts.every((f) => !f.startsWith('derived.') && !f.startsWith('params.'))).toBe(true);
    expect(result.missingFacts).toEqual(expect.arrayContaining(['income.priorYearAnnual', 'household.adults']));
  });

  it('an empty profile is pending everywhere and never unlikely', () => {
    const evaluation = evaluate(pack, {}, []);
    for (const program of evaluation.programs) expect(program.verdict).toBe('PENDING');
  });
});
