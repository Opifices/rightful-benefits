import { describe, expect, it } from 'vitest';
import { PROMPTS, intakeToFacts } from './prompts';

describe('prompt catalog', () => {
  it('gives the judgment prompt no way to say a requirement is not met (R5)', () => {
    const schema = PROMPTS.requirementJudge.jsonSchema as { properties: { verdict: { enum: string[] } } };
    expect(schema.properties.verdict.enum).toEqual(['MET', 'PENDING']);
  });

  it('declares every private prompt as class P and only on device', () => {
    for (const prompt of [PROMPTS.intakeExtract, PROMPTS.payslipExtract, PROMPTS.requirementJudge, PROMPTS.nextStepSheet]) {
      expect(prompt.dataClass).toBe('P');
    }
  });

  it('drops facts the description did not state', () => {
    expect(intakeToFacts({
      applicantAge: 34, adults: 1, minors: 2, singleParent: true, residenceYears: null, householdMonths: null,
      
    })).toEqual([
      { fact: 'applicant.age', value: 34 },
      { fact: 'household.adults', value: 1 },
      { fact: 'household.minors', value: 2 },
      { fact: 'household.singleParent', value: true },
    ]);
  });
});

it('permits unreadable dates as an extraction draft, not a confirmed document',()=>{
  const parsed=PROMPTS.payslipExtract.parse(JSON.stringify({documentType:'payslip',periodStart:null,periodEnd:null,amount:890,issuer:null}));
  expect(parsed.periodStart).toBeNull();expect(parsed.periodEnd).toBeNull();
});

it('ignores legacy financial fields returned by intake', () => {
  const raw = {applicantAge: 34, adults: null, minors: null, singleParent: null, residenceYears: null, householdMonths: null, savingsExcludingHome: 5000, debts: 120, currentMonthlyIncome: 890};
  const parsed = PROMPTS.intakeExtract.parse(JSON.stringify(raw));
  expect(Object.keys(parsed)).not.toContain('savingsExcludingHome');
  expect(intakeToFacts(parsed)).toEqual([{fact: 'applicant.age', value: 34}]);
});
