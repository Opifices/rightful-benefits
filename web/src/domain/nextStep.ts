import type { Evaluation, ProgramResult, Verdict } from './evaluator';
import type { RulePack } from './pack';
import { formatDate } from './dates';

export const SHEET_MAX_WORDS = 150;

const VERDICT_TEXT: Record<Verdict, string> = {
  LIKELY: 'passes preliminary screening',
  PENDING: 'not decided yet',
  UNLIKELY_BY_RULE: 'unlikely under one rule; you can still apply',
};

const bestRoute = (program: ProgramResult) => program.routes.find((r) => r.id === program.bestRouteId) ?? program.routes[0]!;

const programLine = (program: ProgramResult): string => {
  const route = bestRoute(program);
  const open = route.requirements.filter((r) => r.status !== 'MET');
  const openText = open.length > 0 ? ` Still open: ${open.slice(0, 2).map((r) => r.title.toLowerCase()).join('; ')}${open.length > 2 ? `; and ${open.length - 2} more` : ''}.` : '';
  return `${program.officialName}: ${VERDICT_TEXT[program.verdict]} (${route.title.toLowerCase()}).${openText}`;
};

/** Deterministic next-step sheet: the fallback, and the only facts a generated sheet may use. */
export const templateSheet = (evaluation: Evaluation, pack: RulePack): string => {
  if (evaluation.blockedReason) return `Screening pending: ${evaluation.blockedReason}`;
  const bring = [
    ...new Set(
      evaluation.programs.flatMap((program) =>
        // Documents for open requirements first: those are what move the decision.
        bestRoute(program).requirements.filter(r=>!r.notApplicable).sort((a, b) => Number(a.status === 'MET') - Number(b.status === 'MET')),
      ).flatMap((r) => r.evidence.stillNeeded.map((need) => need.label.split(':')[0]!.trim())),
    ),
  ].slice(0, 3);
  const alternative = evaluation.programs.find(p => p.id === 'imv')?.routes.find(r => r.id === 'imv.worsened');
  const mismatch = evaluation.programs.find(p => p.id === 'imv')?.routes.find(r => r.id === 'imv.general')?.requirements.find(q => q.id === 'imv.income.priorYear')?.evidence.provided.some(a => a.verdict === 'WRONG_PERIOD');
  const offices = [...new Set(evaluation.programs.map((p) => p.office))];
  const lines = [
    `Your next step, ${formatDate(evaluation.applicationDate)}`,
    ...evaluation.programs.map(programLine),
    ...(mismatch && alternative && alternative.verdict !== 'UNLIKELY_BY_RULE' ? ['Also review the current-year route (Art. 11.5); confirm household income separately.'] : []),
    ...(bring.length > 0 ? [`Bring: ${bring.join('; ')}.`] : []),
    `Where: ${offices.join(' / ')}.`,
    `Rules: ${pack.packId} version ${pack.version}. This is a screening, not a decision; applying is always your right.`,
  ];
  return lines.join('\n');
};

export type GuardResult = { ok: true } | { ok: false; reason: string };

/** Only accept the authoritative sheet, allowing whitespace differences. Numerical
 * validation cannot detect semantic reversals; free-form text is never authoritative. */
export const guardGeneratedSheet = (text: string, source: string): GuardResult => {
  const normalize = (s: string) => s.trim().replace(/\s+/g, ' ');
  return normalize(text) === normalize(source)
    ? { ok: true }
    : { ok: false, reason: 'Generated text changes the authoritative plan.' };
};
