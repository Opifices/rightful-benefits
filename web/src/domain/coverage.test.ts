import { describe, expect, it } from 'vitest';
import { calendarCoverage } from './coverage';
import { validFactValue, supportsApplicationDate } from './inputValidation';
import { pack, octoberPayslip } from '../test/fixtures';
const prior=pack.requirements.find(q=>q.id==='imv.income.priorYear')!.evidence[0]!;
const current=pack.requirements.find(q=>q.id==='imv.income.currentYear')!.evidence[0]!;
const date='2026-11-21';
describe('calendar coverage (not legal proof)',()=>{
  it('counts October only in the current year',()=>{expect(calendarCoverage(prior,[octoberPayslip],date)?.coveredDays).toBe(0);expect(calendarCoverage(current,[octoberPayslip],date)?.coveredDays).toBe(31);});
  it('does not double count overlapping or duplicate documents',()=>{const c=calendarCoverage(current,[octoberPayslip,{...octoberPayslip,id:'copy',periodStart:'2026-10-15',periodEnd:'2026-11-05'},octoberPayslip],date)!;expect(c.coveredDays).toBe(36);expect(c.gaps).toEqual([{start:'2026-01-01',end:'2026-09-30'},{start:'2026-11-06',end:date}]);});
  it('excludes unconfirmed future periods',()=>expect(calendarCoverage(current,[{...octoberPayslip,periodStart:'2026-11-01',periodEnd:'2026-12-31'}],date)?.coveredDays).toBe(0));
  it('ignores malformed and unaccepted documents',()=>expect(calendarCoverage(current,[{...octoberPayslip,periodEnd:'2026-02-30'},{...octoberPayslip,type:'id_document'}],date)?.coveredDays).toBe(0));
  it('has a 366-day leap year and inclusive endpoints',()=>expect(calendarCoverage(prior,[],'2025-01-01')?.totalDays).toBe(366));
  it('refuses invalid dates',()=>expect(calendarCoverage(current,[],'2026-02-30')).toBeNull());
});
describe('input boundary',()=>{
  it('rejects zero adults, fractional household counts and invalid dates',()=>{expect(validFactValue('household.adults',0)).toBe(false);expect(validFactValue('household.minors',1.5)).toBe(false);expect(validFactValue('application.date','2026-02-30')).toBe(false);});
  it('accepts zero income, zero minors, fractional years and false',()=>{expect(validFactValue('income.priorYearAnnual',0)).toBe(true);expect(validFactValue('household.minors',0)).toBe(true);expect(validFactValue('applicant.residenceYears',1.5)).toBe(true);expect(validFactValue('household.singleParent',false)).toBe(true);});
  it('does not apply annual parameters to another year',()=>{expect(supportsApplicationDate(pack,date)).toBe(true);expect(supportsApplicationDate(pack,'2027-01-01')).toBe(false);expect(supportsApplicationDate(pack,undefined)).toBe(false);});
});
