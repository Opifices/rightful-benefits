import type { FactKey, Profile } from './facts';
import type { RulePack, Scale } from './pack';

/**
 * Values computed from confirmed facts and pack parameters, so that rules never
 * ask a model, or the rule author, to do arithmetic on the household.
 */
export const DERIVED_KEYS = [
  'derived.householdSize',
  'derived.annexI',
  'derived.annexII',
  'derived.guaranteedIndividualMonthly',
  'derived.guaranteedIndividualAnnual',
  'derived.guaranteedHouseholdMonthly',
  'derived.priorYearMonthlyAverage',
  'derived.applicationMonth',
  'derived.applicationYear',
] as const;

export type DerivedKey = (typeof DERIVED_KEYS)[number];

/** Which facts each derived value needs; used to tell the family what to answer. */
export const DERIVED_DEPENDENCIES: Record<DerivedKey, readonly FactKey[]> = {
  'derived.householdSize': ['household.adults', 'household.minors'],
  'derived.annexI': ['household.adults', 'household.minors'],
  'derived.annexII': ['household.adults', 'household.minors'],
  'derived.guaranteedIndividualMonthly': [],
  'derived.guaranteedIndividualAnnual': [],
  'derived.guaranteedHouseholdMonthly': ['household.adults', 'household.minors', 'household.singleParent', 'household.singleParentConfirmed', 'household.disability65'],
  'derived.priorYearMonthlyAverage': ['income.priorYearAnnual'],
  'derived.applicationMonth': ['application.date'],
  'derived.applicationYear': ['application.date'],
};

export const REQUIRED_PARAMETERS = ['guaranteedIncomeIndividualMonthly', 'singleParentSupplementRate','disabilitySupplementRate','incomeMarginMonthly','netAssetsMultiplier','assetTestMultiplier','annexIVIncomeMultiplier','capiIncomeMultiplier','capiNetAssetsFactor'] as const;

export type EngineData = Readonly<Record<string, unknown>>;

const numberFact = (profile: Profile, key: FactKey): number | undefined => {
  const value = profile[key]?.value;
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};

const booleanFact = (profile: Profile, key: FactKey): boolean | undefined => {
  const value = profile[key]?.value;
  return typeof value === 'boolean' ? value : undefined;
};

export const scaleCoefficient = (scale: Scale, adults: number, minors: number): number => {
  const row = scale.rows.find(
    (r) => r.adults === adults && (r.minors === minors || (r.orMore === true && minors >= r.minors)),
  );
  return row ? row.coefficient : scale.others;
};

const parseIsoDate = (value: unknown): { year: number; month: number } | undefined => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  return { year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) };
};

const householdAmount = (
  base: number,
  supplementRate: number,
  adults: number | undefined,
  minors: number | undefined,
  singleParent: boolean | undefined,
  annexI: number | undefined,
  disability: boolean | undefined,
  disabilityRate: number,
  classificationConfirmed: boolean | undefined,
): number | undefined => {
  if (adults === undefined || minors === undefined || annexI === undefined) return undefined;
  const isSingleParent = minors === 0 ? false : singleParent;
  if (isSingleParent === undefined || disability === undefined || (minors > 0 && classificationConfirmed !== true)) return undefined;
  return Math.round((base * annexI + (isSingleParent ? base * supplementRate : 0) + (disability ? base * disabilityRate : 0)) * 100) / 100;
};

export const deriveFacts = (pack: RulePack, profile: Profile): EngineData => {
  const base = pack.parameters.guaranteedIncomeIndividualMonthly ?? Number.NaN;
  const supplementRate = pack.parameters.singleParentSupplementRate ?? Number.NaN;
  const adults = numberFact(profile, 'household.adults');
  const minors = numberFact(profile, 'household.minors');
  const bothKnown = adults !== undefined && minors !== undefined;
  const annexI = bothKnown ? scaleCoefficient(pack.scales.annexI, adults, minors) : undefined;
  const annexII = bothKnown ? scaleCoefficient(pack.scales.annexII, adults, minors) : undefined;
  const priorYear = numberFact(profile, 'income.priorYearAnnual');
  const date = parseIsoDate(profile['application.date']?.value);

  const derived: Record<DerivedKey, number | undefined> = {
    'derived.householdSize': bothKnown ? adults + minors : undefined,
    'derived.annexI': annexI,
    'derived.annexII': annexII,
    'derived.guaranteedIndividualMonthly': base,
    'derived.guaranteedIndividualAnnual': base * 12,
    'derived.guaranteedHouseholdMonthly': householdAmount(
      base, supplementRate, adults, minors, booleanFact(profile, 'household.singleParent'), annexI, booleanFact(profile, 'household.disability65'), pack.parameters.disabilitySupplementRate ?? Number.NaN, booleanFact(profile, 'household.singleParentConfirmed'),
    ),
    'derived.priorYearMonthlyAverage': priorYear === undefined ? undefined : priorYear / 12,
    'derived.applicationMonth': date?.month,
    'derived.applicationYear': date?.year,
  };

  const facts = Object.fromEntries(Object.entries(profile).map(([key, entry]) => [key, entry?.value]));
  const params = Object.fromEntries(Object.entries(pack.parameters).map(([key, value]) => [`params.${key}`, value]));
  return { ...facts, ...params, ...derived };
};
