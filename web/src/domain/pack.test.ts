import { describe, expect, it } from 'vitest';
import packJson from '../../../shared/rule-packs/es-ley-19-2021.2026.2.json';
import { parseRulePack, RulePackError } from './pack';

const clone = (): Record<string, unknown> => structuredClone(packJson) as unknown as Record<string, unknown>;

describe('parseRulePack', () => {
  it('accepts the bundled Ley 19/2021 pack', () => {
    const pack = parseRulePack(packJson);
    expect(pack.programs.map((p) => p.id)).toEqual(['imv', 'capi']);
    expect(pack.requirements.length).toBeGreaterThan(10);
  });

  it('rejects a rule that references an unknown fact (typo protection)', () => {
    const json = clone();
    const reqs = json.requirements as Array<Record<string, unknown>>;
    reqs[0]!.rule = { '>=': [{ var: 'applicant.agee' }, 23] };
    expect(() => parseRulePack(json)).toThrow(/applicant\.agee/);
  });

  it('rejects a program that points at a missing requirement', () => {
    const json = clone();
    const programs = json.programs as Array<Record<string, unknown>>;
    programs[0]!.common = ['does.not.exist'];
    expect(() => parseRulePack(json)).toThrow(RulePackError);
  });

  it('rejects unsupported operators', () => {
    const json = clone();
    const reqs = json.requirements as Array<Record<string, unknown>>;
    reqs[0]!.rule = { reduce: [[1, 2], { '+': [{ var: 'current' }, { var: 'accumulator' }] }, 0] };
    expect(() => parseRulePack(json)).toThrow(/reduce/);
  });

  it('rejects a pack whose requirement ids are not unique', () => {
    const json = clone();
    const reqs = json.requirements as Array<Record<string, unknown>>;
    reqs[1]!.id = reqs[0]!.id;
    expect(() => parseRulePack(json)).toThrow(/duplicate/i);
  });
});

describe('V3.1 pack boundaries',()=>{
  it('rejects wrong operand counts and static division by zero',()=>{
    for (const rule of [{'and':[]},{'<':[1]},{'<':[{'/':[1,0]},2]},{'and':[1,true]}]) {
      const json=clone();(json.requirements as Array<Record<string,unknown>>)[0]!.rule=rule;
      expect(()=>parseRulePack(json)).toThrow(RulePackError);
    }
  });
  it('rejects an impossible validity date',()=>{
    const json=clone();json.effectiveThrough='2026-02-30';expect(()=>parseRulePack(json)).toThrow(RulePackError);
  });
});
