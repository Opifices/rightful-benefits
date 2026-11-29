import { describe, expect, it } from 'vitest';
import { evaluate } from './evaluator';
import { guardGeneratedSheet, templateSheet } from './nextStep';
import { mariaFacts, octoberPayslip, pack, stated } from '../test/fixtures';

describe('templateSheet', () => {
  it('names the program, the documents to bring and where to go, in under 150 words', () => {
    const sheet = templateSheet(evaluate(pack, stated(mariaFacts), [octoberPayslip]), pack);
    expect(sheet).toContain('Ingreso Mínimo Vital');
    expect(sheet).toMatch(/previous calendar year/i);
    expect(sheet).toContain('sede.seg-social.gob.es');
    expect(sheet.split(/\s+/).length).toBeLessThanOrEqual(150);
  });
});

describe('guardGeneratedSheet', () => {
  const source = 'IMV pending. Income 890 euros. Bring 2025 tax return.';
  it('accepts only the authoritative text, with whitespace differences', () => {
    expect(guardGeneratedSheet('IMV pending.\nIncome 890 euros. Bring 2025 tax return.', source)).toEqual({ ok: true });
  });
  it('rejects a number the model invented', () => {
    expect(guardGeneratedSheet('You will receive 1,335 euros a month.', source)).toEqual({ ok: false, reason: expect.stringContaining('authoritative') });
  });
  it('rejects semantic contradiction even without new numbers', () => {
    expect(guardGeneratedSheet('IMV approved. Income 890 euros. Bring 2025 tax return.', source).ok).toBe(false);
  });
  it('rejects text over 150 words', () => {
    expect(guardGeneratedSheet('word '.repeat(151), source).ok).toBe(false);
  });
});
