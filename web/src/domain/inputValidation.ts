import { FACTS, FACT_KEYS, type Profile, type FactKey, type FactValue } from './facts';
import { isIsoDate } from './dates';
import type { RulePack } from './pack';

/** Shape validation, not legal eligibility. Unknown is preferable to a fabricated value. */
export const validFactValue = (key: FactKey, value: unknown): value is FactValue => {
  const spec = FACTS[key];
  if (spec.type === 'boolean') return typeof value === 'boolean';
  if (spec.type === 'date') return isIsoDate(value);
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return false;
  if (key === 'household.adults') return Number.isInteger(value) && value >= 1 && value <= 20;
  if (key === 'applicant.age') return Number.isInteger(value) && value <= 120;
  if (spec.unit === 'people' || spec.unit === 'months') return Number.isInteger(value) && value <= (spec.unit === 'people' ? 20 : 1200);
  if (spec.unit === 'EUR' || spec.unit === 'EUR/month') return value <= 10_000_000 && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
  return value <= 1200;
};

/** This pack has annual monetary parameters. Do not silently apply them to another year. */
export const supportsApplicationDate = (pack: RulePack, date: unknown): boolean =>
  isIsoDate(date) && date.slice(0,4) === pack.version.split('.')[0] && date >= pack.effectiveFrom && date <= pack.effectiveThrough;

/** Unknown, malformed and unconfirmed inputs never enter the engine. */
export const validatedProfile = (profile: Profile): Profile => {
  const clean: Profile = {};
  for (const key of FACT_KEYS) {
    const entry = profile[key];
    if (!entry || !validFactValue(key, entry.value) || !['stated','confirmed-suggestion','document'].includes(entry.provenance)) continue;
    if (entry.provenance !== 'stated' && ['Income','Assets'].includes(FACTS[key].group)) continue;
    clean[key] = entry;
  }
  if (clean['household.singleParent']?.value === true && (clean['household.minors']?.value === 0 || (Number(clean['household.adults']?.value) > 1 && clean['household.singleParentConfirmed']?.value !== true))) delete clean['household.singleParent'];
  return clean;
};
