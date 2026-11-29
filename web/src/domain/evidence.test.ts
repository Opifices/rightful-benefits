import { describe, expect, it } from 'vitest';
import { assessDocument, suggestFactsFromDocuments } from './evidence';
import { octoberPayslip, pack, taxReturn2025 } from '../test/fixtures';
import type { EvidenceNeed } from './pack';

const needOf = (requirementId: string): EvidenceNeed => {
  const need = pack.requirements.find((r) => r.id === requirementId)?.evidence[0];
  if (!need) throw new Error(`no evidence need on ${requirementId}`);
  return need;
};

describe('assessDocument', () => {
  it('an October 2026 payslip cannot prove 2025 income (art. 11.2)', () => {
    const verdict = assessDocument(needOf('imv.income.priorYear'), octoberPayslip, '2026-11-21');
    expect(verdict.verdict).toBe('WRONG_PERIOD');
    expect(verdict.explanation).toContain('October 2026');
    expect(verdict.explanation).toContain('2025');
  });

  it('the same payslip counts toward this year\'s income (art. 11.5)', () => {
    const verdict = assessDocument(needOf('imv.income.currentYear'), octoberPayslip, '2026-11-21');
    expect(verdict.verdict).toBe('PARTIAL');
  });

  it('a 2025 tax return fully covers last year', () => {
    expect(assessDocument(needOf('imv.income.priorYear'), taxReturn2025, '2026-11-21').verdict).toBe('COVERS');
  });

  it('a document type the requirement does not accept is reported as such', () => {
    const verdict = assessDocument(needOf('imv.income.priorYear'), { ...taxReturn2025, type: 'bank_statement' }, '2026-11-21');
    expect(verdict.verdict).toBe('WRONG_TYPE');
  });
});

describe('suggestFactsFromDocuments', () => {
  it('never extrapolates one payslip to household annual or monthly income', () => {
    expect(suggestFactsFromDocuments([octoberPayslip], '2026-11-21')).toEqual([]);
  });
  it('does not silently use annual certificates or double-count duplicates', () => {
    expect(suggestFactsFromDocuments([taxReturn2025, taxReturn2025], '2026-11-21')).toEqual([]);
  });
  it('rejects reversed dates', () => {
    expect(assessDocument(needOf('imv.income.currentYear'), {...octoberPayslip, periodStart: '2026-12-01'}, '2026-11-21').verdict).toBe('INVALID_DOCUMENT');
  });
  it('rejects impossible dates', () => {
    expect(assessDocument(needOf('imv.income.currentYear'), {...octoberPayslip, periodStart: '2026-02-30'}, '2026-11-21').verdict).toBe('INVALID_DOCUMENT');
  });
});
