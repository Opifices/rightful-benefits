import { useMemo, useState, type SetStateAction } from 'react';
import type { FactKey, FactValue, Profile, Provenance } from '../domain/facts';
import type { DocumentFacts } from '../domain/documents';
import { evaluate } from '../domain/evaluator';
import type { RulePack } from '../domain/pack';
import { validFactValue } from '../domain/inputValidation';
import { todayIso, isIsoDate } from '../domain/dates';

export const useSession = (pack: RulePack) => {
  const [state, setState] = useState<{profile: Profile; lastValidDate?: string}>(() => {
    const date = todayIso();
    return {profile: {'application.date': {value: date, provenance: 'stated'}}, lastValidDate: date};
  });
  const {profile} = state;
  const setProfile = (action: SetStateAction<Profile>, dateAnchor?: string) => setState(previous => {
    const next = typeof action === 'function' ? action(previous.profile) : action;
    const date = next['application.date']?.value;
    return {profile: next, lastValidDate: isIsoDate(date) ? date : typeof action === 'function' ? previous.lastValidDate : isIsoDate(dateAnchor) ? dateAnchor : undefined};
  });
  const [documents, setDocuments] = useState<DocumentFacts[]>([]);
  const [notes, setNotes] = useState('');
  const evaluation = useMemo(() => evaluate(pack, profile, documents), [pack, profile, documents]);
  const setFact = (fact: FactKey, value: FactValue | undefined, provenance: Provenance = 'stated', documentId?: string) =>
    setState(({profile: p, lastValidDate}) => {
      const next = { ...p };
      if (p[fact]?.value !== value) {
        // A review is bound to the facts that were reviewed; changed inputs revoke it.
        if (['household.adults','household.minors','applicant.age','household.unitMonths'].includes(fact)) {
          delete next['household.legalUnitConfirmed']; delete next['household.residenceConfirmed']; delete next['household.singleParentConfirmed']; delete next['applicant.individualStatusConfirmed'];
        }
        if (['household.singleParent','household.disability65'].includes(fact)) delete next['household.singleParentConfirmed'];
        if (['applicant.residenceYears','exceptions.residence'].includes(fact)) delete next['household.residenceConfirmed'];
        if (['applicant.independentYears','applicant.socialSecurityMonths','exceptions.independence'].includes(fact)) delete next['applicant.individualStatusConfirmed'];
        if (fact==='income.currentYearMonthlyAverage') delete next['income.currentYearAdjustedConfirmed'];
        if (['income.priorYearAnnual','income.currentYearMonthlyAverage','assets.priorYearNet','assets.priorYearNonCorporate','household.adults','household.minors'].includes(fact)) delete next['income.worsenedThisYear'];
        if (fact==='application.date' && isIsoDate(value) && value !== lastValidDate) {
          delete next['income.currentYearMonthlyAverage']; delete next['income.currentYearAdjustedConfirmed']; delete next['income.worsenedThisYear'];
          delete next['household.legalUnitConfirmed']; delete next['household.residenceConfirmed']; delete next['applicant.individualStatusConfirmed']; delete next['household.singleParentConfirmed'];
          if (!lastValidDate || lastValidDate.slice(0,4)!==value.slice(0,4)) {
            delete next['income.priorYearAnnual']; delete next['assets.priorYearNet']; delete next['assets.priorYearNonCorporate'];
          }
        }
      }
      if (value === undefined || !validFactValue(fact,value)) delete next[fact];
      else next[fact] = { value, provenance, ...(documentId ? { documentId } : {}) };
      return {profile: next, lastValidDate: fact === 'application.date' && isIsoDate(value) ? value : lastValidDate};
    });
  const wipe = () => { setProfile({ 'application.date': { value: todayIso(), provenance: 'stated' } }); setDocuments([]); setNotes(''); };
  return { profile, lastValidDate: state.lastValidDate, setProfile, documents, setDocuments, notes, setNotes, evaluation, setFact, wipe };
};
