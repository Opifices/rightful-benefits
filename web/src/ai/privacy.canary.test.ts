import { describe, expect, it } from 'vitest';
import { AIGateway, PolicyViolation } from './gateway';
import { Ledger } from './ledger';
import { PROMPTS, intakeInput, judgeInput, payslipInput, sheetInput } from './prompts';
import { newsQuestion, officialText, publicFromPassage } from './publicText';
import { privateValuesOf } from './privateValues';
import { FakeBackend } from '../test/fakeBackend';
import { pack, stated } from '../test/fixtures';
import { evaluate } from '../domain/evaluator';
import { templateSheet } from '../domain/nextStep';
import type { DocumentFacts } from '../domain/documents';

/**
 * Plants distinctive values in every class P input, runs every task, and fails if any
 * request that could reach the cloud carries one of them (threat 1 in the design).
 */
const CANARIES = {
  notes: 'canary-note-9f2e lost my job in March',
  issuer: 'CANARY Issuer 7731 S.L.',
  income: 13579.24,
  age: 47,
};

describe('privacy canary', () => {
  it('no class P value appears in any request that could leave the device', async () => {
    const backend = new FakeBackend();
    const ledger = new Ledger();
    const profile = stated({ 'applicant.age': CANARIES.age, 'income.priorYearAnnual': CANARIES.income, 'household.adults': 1, 'household.minors': 1 });
    const docs: DocumentFacts[] = [{ id: 'd1', type: 'payslip', periodStart: '2026-10-01', periodEnd: '2026-10-31', amount: CANARIES.income, issuer: CANARIES.issuer }];
    let role: 'caseworker' | 'editor' = 'caseworker';
    const gateway = new AIGateway({
      backend,
      ledger,
      privateValues: () => privateValuesOf(profile, docs, CANARIES.notes),
      role: () => role,
      config: () => ({ newsEnabled: true, diffModel: 'm', newsModel: 'm', promptVersions: {} }),
    });
    backend.reply = (request) => {
      if (request.jsonSchema === PROMPTS.requirementJudge.jsonSchema) return JSON.stringify({ verdict: 'PENDING', factIdsUsed: [], missingEvidence: '' });
      if (request.jsonSchema === PROMPTS.intakeExtract.jsonSchema) return JSON.stringify({ applicantAge: 47, adults: null, minors: null, singleParent: null, residenceYears: null, householdMonths: null });
      if (request.jsonSchema === PROMPTS.payslipExtract.jsonSchema) return JSON.stringify({ documentType: 'payslip', periodStart: '2026-10-01', periodEnd: '2026-10-31', amount: 13579.24, issuer: CANARIES.issuer });
      if (request.jsonSchema) return JSON.stringify({ unchanged: true, changes: [] });
      return 'Short plain text.';
    };

    const requirement = pack.requirements[0]!;
    const evaluation = evaluate(pack, profile, docs);
    await gateway.runPrivate(PROMPTS.intakeExtract, intakeInput(CANARIES.notes));
    await gateway.runPrivate(PROMPTS.payslipExtract, payslipInput('image/png', 'aGVsbG8='));
    await gateway.runPrivate(PROMPTS.requirementJudge, judgeInput(requirement.exception!.text, CANARIES.notes));
    await gateway.runPrivate(PROMPTS.nextStepSheet, sheetInput(templateSheet(evaluation, pack)));
    await gateway.explainPublic(publicFromPassage(requirement.passage));
    await gateway.liveNews(newsQuestion('Ingreso Mínimo Vital', requirement.title, requirement.passage.article));
    role = 'editor';
    await gateway.diffRuleVersions(officialText('Artículo 11. Old text.'), officialText('Artículo 11. New text.'));

    // An attempt to smuggle a private value through a public method is blocked.
    await expect(gateway.explainPublic(officialText(`Applicant aged ${CANARIES.age} paid by ${CANARIES.issuer}`))).rejects.toBeInstanceOf(PolicyViolation);

    const cloudTraffic = JSON.stringify(backend.cloudRequests());
    expect(backend.cloudRequests().length).toBe(3);
    for (const canary of [CANARIES.notes, CANARIES.issuer, String(CANARIES.income), '13579,24']) {
      expect(cloudTraffic).not.toContain(canary);
    }
    // And the private tasks did run, on the device.
    expect(ledger.entries().filter((e) => e.dataClass === 'P').every((e) => e.reportedRoute === 'ON_DEVICE')).toBe(true);
  });
});
