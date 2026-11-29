/**
 * Catalog of the facts a rule pack may reference. Every fact is class P:
 * it describes one household and never leaves the device.
 */
export const FACT_KEYS = [
  'applicant.age',
  'applicant.residenceYears',
  'applicant.independentYears',
  'applicant.socialSecurityMonths',
  'household.adults',
  'household.minors',
  'household.singleParent',
  'household.unitMonths',
  'household.companyAdministrator',
  'income.priorYearAnnual',
  'income.currentYearMonthlyAverage',
  'assets.grossExcludingHome',
  'assets.debts',
  'household.legalUnitConfirmed',
  'household.residenceConfirmed',
  'household.disability65',
  'household.singleParentConfirmed',
  'assets.priorYearNet',
  'assets.priorYearNonCorporate',
  'income.worsenedThisYear',
  'income.currentYearAdjustedConfirmed',
  'applicant.individualStatusConfirmed',
  'application.date',
  'exceptions.age',
  'exceptions.residence',
  'exceptions.independence',
  'exceptions.unitDuration',
] as const;

export type FactKey = (typeof FACT_KEYS)[number];

export const EXCEPTION_KEYS = [
  'exceptions.age',
  'exceptions.residence',
  'exceptions.independence',
  'exceptions.unitDuration',
] as const satisfies readonly FactKey[];

export type ExceptionKey = (typeof EXCEPTION_KEYS)[number];

export type FactType = 'number' | 'boolean' | 'date';

export type FactSpec = {
  type: FactType;
  label: string;
  question: string;
  unit?: 'years' | 'months' | 'EUR' | 'EUR/month' | 'people';
  group: 'Applicant' | 'Household' | 'Income' | 'Assets' | 'Application' | 'Exceptions';
};

export const FACTS: Record<FactKey, FactSpec> = {
  'applicant.age': { type: 'number', unit: 'years', group: 'Applicant', label: 'Age of the applicant', question: 'How old is the person who will apply?' },
  'applicant.residenceYears': { type: 'number', unit: 'years', group: 'Applicant', label: 'Continuous legal residence in Spain', question: 'For how many years has the applicant lived legally and continuously in Spain?' },
  'applicant.independentYears': { type: 'number', unit: 'years', group: 'Applicant', label: 'Years living independently', question: 'For how many years has the applicant lived apart from parents or guardians?' },
  'applicant.socialSecurityMonths': { type: 'number', unit: 'months', group: 'Applicant', label: 'Months registered with Social Security while independent', question: 'During those years, for how many months was the applicant registered with Social Security?' },
  'household.adults': { type: 'number', unit: 'people', group: 'Household', label: 'Adults in the household unit', question: 'How many adults (18 or older) live in the household unit?' },
  'household.minors': { type: 'number', unit: 'people', group: 'Household', label: 'Minors in the household unit', question: 'How many children under 18 live in the household unit?' },
  'household.singleParent': { type: 'boolean', group: 'Household', label: 'Single-parent household', question: 'Does the household meet the statutory single-parent classification? Special cases need review.' },
  'household.unitMonths': { type: 'number', unit: 'months', group: 'Household', label: 'Months the household unit has existed', question: 'For how many months has the household lived together as it is now?' },
  'household.companyAdministrator': { type: 'boolean', group: 'Household', label: 'A member administers an active company', question: 'Is anyone in the household the legal administrator of a company that is still trading?' },
  'income.priorYearAnnual': { type: 'number', unit: 'EUR', group: 'Income', label: 'Household income last calendar year', question: 'What was the legally countable household income for the previous calendar year (Article 20)? Leave unknown if not calculated.' },
  'income.currentYearMonthlyAverage': { type: 'number', unit: 'EUR/month', group: 'Income', label: 'Average monthly income this year', question: 'What is the proportional monthly average of legally countable household income this year (Article 11.5)? Leave unknown if not calculated.' },
  'assets.grossExcludingHome': { type: 'number', unit: 'EUR', group: 'Assets', label: 'Savings and property (unverified notes only)', question: 'What are savings, accounts and property worth, not counting the home you live in?' },
  'assets.debts': { type: 'number', unit: 'EUR', group: 'Assets', label: 'Debts (unverified notes only)', question: 'How much does the household owe, not counting the mortgage on the home?' },
  'household.legalUnitConfirmed': { type: 'boolean', group: 'Household', label: "Household legal status confirmed", question: "Has a caseworker confirmed the legal household or individual-beneficiary status, including relationships, custody and any special living arrangements?" },
  'household.residenceConfirmed': { type: 'boolean', group: 'Household', label: "Residence for all household members confirmed", question: "Has the legal and effective residence requirement (or an applicable exception) been confirmed for every household member?" },
  'household.disability65': { type: 'boolean', group: 'Household', label: "Recognised disability of at least 65%", question: "Does any member have recognised disability of at least 65%, relevant to the guaranteed-income supplement?" },
  'household.singleParentConfirmed': { type: 'boolean', group: 'Household', label: "Single-parent legal classification confirmed", question: "Has the legal classification for the single-parent supplement been checked, including any special two-adult case?" },
  'assets.priorYearNet': { type: 'number', unit: 'EUR', group: 'Assets', label: "Prior-year statutory net assets", question: "What were the legally valued net assets for the preceding exercise under Article 20, including applicable corporate assets? Leave unknown if not checked." },
  'assets.priorYearNonCorporate': { type: 'number', unit: 'EUR', group: 'Assets', label: "Prior-year statutory non-corporate assets", question: "What was the legally valued non-corporate asset total for the preceding exercise (Annex III)? Leave unknown if not checked." },
  'income.worsenedThisYear': { type: 'boolean', group: 'Income', label: "Economic vulnerability arose this year", question: "Did economic vulnerability arise during the current year, rather than already existing last year?" },
  'income.currentYearAdjustedConfirmed': { type: 'boolean', group: 'Income', label: "Current-year countable income reviewed", question: "Has the proportional current-year income been checked, including the Article 11.5 treatment of qualifying expired unemployment or cessation benefits?" },
  'applicant.individualStatusConfirmed': { type: 'boolean', group: 'Applicant', label: "Individual beneficiary status reviewed", question: "For an individual applicant, has a caseworker confirmed individual beneficiary status under Article 4, including marital or partnership circumstances?" },
  'application.date': { type: 'date', group: 'Application', label: 'Planned application date', question: 'When will the application be submitted? Changing the date resets date-dependent reviews; changing the year also resets prior-year income and assets.' },
  'exceptions.age': { type: 'boolean', group: 'Exceptions', label: 'An age exception applies', question: 'Does one of the legal exceptions to the minimum age apply?' },
  'exceptions.residence': { type: 'boolean', group: 'Exceptions', label: 'A residence exception applies', question: 'Does one of the legal exceptions to the one-year residence rule apply?' },
  'exceptions.independence': { type: 'boolean', group: 'Exceptions', label: 'An independence exception applies', question: 'Does one of the legal exceptions to the two-years-independent rule apply?' },
  'exceptions.unitDuration': { type: 'boolean', group: 'Exceptions', label: 'A household-duration exception applies', question: 'Does one of the legal exceptions to the six-month household rule apply?' },
};

/** Who put a value in the profile. Only confirmed values ever reach the rules. */
export type Provenance = 'stated' | 'document' | 'confirmed-suggestion';

export type FactValue = number | boolean | string;

export type FactEntry = {
  value: FactValue;
  provenance: Provenance;
  /** Document that supplied the value, when provenance is `document`. */
  documentId?: string;
};

export type Profile = Partial<Record<FactKey, FactEntry>>;

export const isFactKey = (key: string): key is FactKey =>
  (FACT_KEYS as readonly string[]).includes(key);
