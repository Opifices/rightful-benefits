// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSession } from './useSession';
import { demoProfile } from './demo';
import { pack } from '../test/fixtures';

const setup = () => {
  const hook = renderHook(() => useSession(pack));
  act(() => hook.result.current.setProfile({...demoProfile(),
    'income.priorYearAnnual': {value: 21000, provenance: 'stated'},
    'income.currentYearMonthlyAverage': {value: 890, provenance: 'stated'},
  }));
  return hook.result;
};
describe('application date edits', () => {
  it('temporarily clears the date without deleting facts or issuing a screening', () => {
    const result = setup();
    act(() => result.current.setFact('application.date', undefined));
    expect(result.current.profile['income.priorYearAnnual']?.value).toBe(21000);
    expect(result.current.profile['income.currentYearMonthlyAverage']?.value).toBe(890);
    expect(result.current.evaluation.blockedReason).toBeTruthy();
    act(() => result.current.setFact('application.date', '2026-11-21'));
    expect(result.current.profile['income.currentYearMonthlyAverage']?.value).toBe(890);
    expect(result.current.profile['household.singleParentConfirmed']?.value).toBe(true);
  });
  it('preserves prior-year amounts after a same-year change but revokes date-dependent reviews', () => {
    const result = setup();
    act(() => result.current.setFact('application.date', undefined));
    act(() => result.current.setFact('application.date', '2026-11-22'));
    expect(result.current.profile['income.priorYearAnnual']?.value).toBe(21000);
    expect(result.current.profile['assets.priorYearNet']?.value).toBe(1200);
    expect(result.current.profile['assets.priorYearNonCorporate']?.value).toBe(1200);
    expect(result.current.profile['income.currentYearMonthlyAverage']).toBeUndefined();
    expect(result.current.profile['household.singleParentConfirmed']).toBeUndefined();
  });
  it('retains the last valid date when restoring a saved incomplete date', () => {
    const result = setup();
    act(() => result.current.setFact('application.date', undefined));
    const saved = {profile: result.current.profile, lastValidDate: result.current.lastValidDate};
    act(() => result.current.wipe());
    act(() => result.current.setProfile(saved.profile, saved.lastValidDate));
    act(() => result.current.setFact('application.date', '2026-11-21'));
    expect(result.current.profile['income.priorYearAnnual']?.value).toBe(21000);
    expect(result.current.profile['income.currentYearMonthlyAverage']?.value).toBe(890);
  });
  it('invalidates annual amounts after an actual year change', () => {
    const result = setup();
    act(() => result.current.setFact('application.date', undefined));
    act(() => result.current.setFact('application.date', '2027-01-01'));
    expect(result.current.profile['income.priorYearAnnual']).toBeUndefined();
    expect(result.current.profile['assets.priorYearNet']).toBeUndefined();
    expect(result.current.profile['assets.priorYearNonCorporate']).toBeUndefined();
    expect(result.current.evaluation.blockedReason).toBeTruthy();
  });
});
