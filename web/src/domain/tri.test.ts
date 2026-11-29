import { describe, expect, it } from 'vitest';
import jsonLogic from 'json-logic-js';
import { collectVars, evaluateTri, RuleSyntaxError } from './tri';

const v = (name: string) => ({ var: name });

describe('evaluateTri: Kleene three-valued logic over JsonLogic', () => {
  it('returns unknown with the missing variable when a fact is absent', () => {
    expect(evaluateTri({ '>=': [v('age'), 23] }, {})).toEqual({ known: false, missing: ['age'] });
  });

  it('treats null like a missing fact', () => {
    expect(evaluateTri({ '>=': [v('age'), 23] }, { age: null })).toEqual({ known: false, missing: ['age'] });
  });

  it('and: a definite false wins over unknown', () => {
    expect(evaluateTri({ and: [{ '>': [v('a'), 1] }, { '>': [v('b'), 1] }] }, { a: 0 })).toEqual({ known: true, value: false });
  });

  it('and: true with unknown stays unknown', () => {
    expect(evaluateTri({ and: [{ '>': [v('a'), 1] }, { '>': [v('b'), 1] }] }, { a: 5 })).toEqual({ known: false, missing: ['b'] });
  });

  it('or: a definite true wins over unknown', () => {
    expect(evaluateTri({ or: [{ '>': [v('a'), 1] }, v('exception')] }, { a: 5 })).toEqual({ known: true, value: true });
  });

  it('or: false with unknown stays unknown, so an unanswered exception keeps a requirement open', () => {
    expect(evaluateTri({ or: [{ '>=': [v('age'), 23] }, { '==': [v('exception'), true] }] }, { age: 20 })).toEqual({
      known: false,
      missing: ['exception'],
    });
  });

  it('negation of unknown is unknown', () => {
    expect(evaluateTri({ '!': [v('x')] }, {})).toEqual({ known: false, missing: ['x'] });
  });

  it('arithmetic propagates unknown and reports each missing variable once', () => {
    expect(evaluateTri({ '<': [{ '-': [v('g'), v('d')] }, { '*': [v('g'), 2] }] }, {})).toEqual({ known: false, missing: ['g', 'd'] });
  });

  it('reads dotted keys from flat data and from nested objects', () => {
    expect(evaluateTri(v('a.b'), { 'a.b': 1 })).toEqual({ known: true, value: 1 });
    expect(evaluateTri(v('a.b'), { a: { b: 2 } })).toEqual({ known: true, value: 2 });
  });

  it('rejects operators outside the supported subset', () => {
    expect(() => evaluateTri({ map: [[1], { var: '' }] }, {})).toThrow(RuleSyntaxError);
  });

  it('collects every variable a rule references', () => {
    expect(collectVars({ or: [{ '>=': [v('a'), 1] }, { and: [v('b'), { '!': v('c') }] }] }).sort()).toEqual(['a', 'b', 'c']);
  });

  describe('agrees with json-logic-js whenever every fact is known', () => {
    const rules: unknown[] = [
      { or: [{ '>=': [v('age'), 23] }, { and: [{ '>=': [v('age'), 18] }, { '>': [v('minors'), 0] }] }] },
      { '<=': [{ '/': [v('income'), 12] }, { '-': [{ '*': [v('base'), v('coef')] }, 10] }] },
      { if: [{ '>': [v('minors'), 0] }, 'family', 'single'] },
      { '<': [1, v('age'), 30] },
      { in: [v('type'), ['payslip', 'tax_return']] },
      { '!=': [v('flag'), true] },
      { max: [v('a'), v('b'), 3] },
    ];
    const datasets = [
      { age: 34, minors: 2, income: 21000, base: 733.6, coef: 1.6, type: 'payslip', flag: false, a: 1, b: 9 },
      { age: 20, minors: 0, income: 9000, base: 733.6, coef: 1, type: 'other', flag: true, a: 5, b: 2 },
      { age: 18, minors: 1, income: 0, base: 733.6, coef: 2.2, type: 'tax_return', flag: false, a: 0, b: 0 },
    ];
    for (const [i, rule] of rules.entries()) {
      for (const [j, data] of datasets.entries()) {
        it(`rule ${i} on dataset ${j}`, () => {
          const ours = evaluateTri(rule, data);
          expect(ours.known).toBe(true);
          if (ours.known) expect(ours.value).toEqual(jsonLogic.apply(rule as jsonLogic.RulesLogic, data));
        });
      }
    }
  });
});
