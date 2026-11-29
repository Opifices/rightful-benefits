import { describe, expect, it } from 'vitest';
import { deriveFacts, scaleCoefficient } from './derive';
import { mariaFacts, pack, stated } from '../test/fixtures';

describe('scaleCoefficient', () => {
  it('reads annex I and annex II rows, including "or more" rows and the fallback', () => {
    expect(scaleCoefficient(pack.scales.annexI, 1, 2)).toBe(1.6);
    expect(scaleCoefficient(pack.scales.annexII, 1, 2)).toBe(1.8);
    expect(scaleCoefficient(pack.scales.annexI, 2, 5)).toBe(2.2);
    expect(scaleCoefficient(pack.scales.annexII, 6, 0)).toBe(2.6);
  });
});

describe('deriveFacts', () => {
  it('computes the guaranteed income for María, including the single-parent supplement (art. 13.2.c)', () => {
    const data = deriveFacts(pack, stated(mariaFacts));
    expect(data['derived.guaranteedHouseholdMonthly']).toBe(1335.15);
    expect(data['derived.householdSize']).toBe(3);
    expect(data['derived.applicationMonth']).toBe(11);
  });

  it('matches the published 2026 amount for two adults and two children (€1,393.84)', () => {
    const data = deriveFacts(pack, stated({ 'household.adults': 2, 'household.minors': 2, 'household.singleParent': false, 'household.disability65': false, 'household.singleParentConfirmed': true }));
    expect(data['derived.guaranteedHouseholdMonthly']).toBeCloseTo(1393.84, 2);
  });

  it('leaves the household amount unknown when single-parent status is unknown and there are children', () => {
    const data = deriveFacts(pack, stated({ 'household.adults': 1, 'household.minors': 1 }));
    expect(data['derived.guaranteedHouseholdMonthly']).toBeUndefined();
  });

  it('requires explicit disability and classification confirmations', () => {
    const known = { 'household.adults': 1, 'household.minors': 1, 'household.singleParent': true } as const;
    expect(deriveFacts(pack, stated({...known, 'household.disability65': false}))['derived.guaranteedHouseholdMonthly']).toBeUndefined();
    expect(deriveFacts(pack, stated({...known, 'household.singleParentConfirmed': true}))['derived.guaranteedHouseholdMonthly']).toBeUndefined();
  });

  it('needs no single-parent answer when there are no children', () => {
    const data = deriveFacts(pack, stated({ 'household.adults': 1, 'household.minors': 0, 'household.disability65': false }));
    expect(data['derived.guaranteedHouseholdMonthly']).toBeCloseTo(733.6, 6);
  });
});
