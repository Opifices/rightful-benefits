import { test } from 'vitest';
import assert from 'node:assert/strict';
import { evaluate } from '../src/domain/evaluator';
import { assessDocument, suggestFactsFromDocuments, validDocument } from '../src/domain/evidence';
import { templateSheet, guardGeneratedSheet } from '../src/domain/nextStep';
import { demoProfile, demoPayslip } from '../src/ui/demo';
import { calendarCoverage } from '../src/domain/coverage';
import { validFactValue, supportsApplicationDate } from '../src/domain/inputValidation';
import { evaluateTri, validateExpression } from '../src/domain/tri';
import pack from '../../shared/rule-packs/es-ley-19-2021.2026.2.json';
const profile=demoProfile(),app='2026-11-21';const prior=pack.requirements.find(r=>r.id==='imv.income.priorYear').evidence[0];const current=pack.requirements.find(r=>r.id==='imv.income.currentYear').evidence[0];
test('October cannot prove previous calendar year',()=>assert.equal(assessDocument(prior,demoPayslip,app).verdict,'WRONG_PERIOD'));test('October partially covers current year',()=>assert.equal(assessDocument(current,demoPayslip,app).verdict,'PARTIAL'));test('no household-income inference from net payslip',()=>assert.deepEqual(suggestFactsFromDocuments([demoPayslip],app),[]));test('rejects reversed date range',()=>assert.equal(validDocument({...demoPayslip,periodStart:'2026-12-01'}),false));test('rejects impossible dates',()=>assert.equal(validDocument({...demoPayslip,periodStart:'2026-02-30'}),false));test('rejects negative amount',()=>assert.equal(validDocument({...demoPayslip,amount:-1}),false));const annual={...demoPayslip,id:'annual',type:'tax_return',periodStart:'2025-01-01',periodEnd:'2025-12-31',amount:21000};test('annual document covers prior calendar year',()=>assert.equal(assessDocument(prior,annual,app).verdict,'COVERS'));test('duplicate annual evidence cannot inflate income',()=>assert.deepEqual(suggestFactsFromDocuments([annual,annual],app),[]));const e=evaluate(pack,profile,[demoPayslip]);const sheet=templateSheet(e,pack);test('María keeps current-year route pending',()=>assert.equal(e.programs[0].routes.find(r=>r.id==='imv.worsened').verdict,'PENDING'));test('plan points to Art 11.5',()=>assert.match(sheet,/Art\. 11\.5/));test('plan remains under 150 words for María',()=>assert.ok(sheet.split(/\s+/).length<=150));test('guard blocks semantic reversal',()=>assert.equal(guardGeneratedSheet('IMV approved.','IMV pending.').ok,false));test('guard accepts authoritative plan with whitespace',()=>assert.equal(guardGeneratedSheet('  '+sheet+'  ',sheet).ok,true));const e2=evaluate(pack,{...profile,'income.priorYearAnnual':{value:21000,provenance:'stated'}},[annual]);test('second case retains annual income result',()=>assert.equal(e2.programs[0].routes[0].requirements.find(r=>r.id==='imv.income.priorYear').evidence.provided[0].verdict,'COVERS'));

test('current year coverage is 31 of 325 days',()=>{const c=calendarCoverage(current,[demoPayslip],app);assert.equal(c.coveredDays,31);assert.equal(c.totalDays,325);assert.equal(c.gaps.length,2)});
test('prior year coverage is zero',()=>assert.equal(calendarCoverage(prior,[demoPayslip],app).coveredDays,0));
test('union counts duplicates and overlaps once',()=>{const c=calendarCoverage(current,[demoPayslip,demoPayslip,{...demoPayslip,id:'overlap',periodStart:'2026-10-15',periodEnd:'2026-11-05'}],app);assert.equal(c.coveredDays,36);assert.deepEqual(c.gaps,[{start:'2026-01-01',end:'2026-09-30'},{start:'2026-11-06',end:app}])});
test('future period rejected',()=>assert.equal(calendarCoverage(current,[{...demoPayslip,periodStart:'2026-11-01',periodEnd:'2026-12-31'}],app).coveredDays,0));
test('invalid and wrong-type documents excluded',()=>assert.equal(calendarCoverage(current,[{...demoPayslip,periodEnd:'2026-02-30'},{...demoPayslip,type:'id_document'}],app).coveredDays,0));
test('annual certificate covers all 365 days',()=>assert.deepEqual(calendarCoverage(prior,[annual],app).gaps,[]));
test('leap year has 366 days',()=>assert.equal(calendarCoverage(prior,[],'2025-01-01').totalDays,366));
test('bad date returns null',()=>assert.equal(calendarCoverage(current,[],'2026-02-30'),null));
test('zero adults and fractional minors are invalid',()=>{assert.equal(validFactValue('household.adults',0),false);assert.equal(validFactValue('household.minors',1.5),false)});
test('zero income and false remain known',()=>{assert.equal(validFactValue('income.priorYearAnnual',0),true);assert.equal(validFactValue('household.singleParent',false),true)});
test('reject invalid age and date',()=>{assert.equal(validFactValue('applicant.age',121),false);assert.equal(validFactValue('application.date','2026-02-30'),false)});
test('annual pack applies only to its year',()=>{assert.equal(supportsApplicationDate(pack,app),true);assert.equal(supportsApplicationDate(pack,'2027-01-01'),false);assert.equal(supportsApplicationDate(pack,undefined),false)});
const both=evaluate(pack,{...profile,'income.priorYearAnnual':{value:21000,provenance:'stated'},'income.currentYearMonthlyAverage':{value:890,provenance:'stated'}},[annual]);
test('declared income case distinguishes routes without AI',()=>{const imv=both.programs.find(p=>p.id==='imv');assert.equal(imv.routes.find(r=>r.id==='imv.general').verdict,'UNLIKELY_BY_RULE');assert.equal(imv.routes.find(r=>r.id==='imv.worsened').verdict,'LIKELY');assert.equal(imv.bestRouteId,'imv.worsened')});

