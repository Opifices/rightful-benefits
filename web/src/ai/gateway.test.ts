import { beforeEach, describe, expect, it } from 'vitest';
import { AIGateway, LocalModelUnavailable, ModelOutputInvalid, PolicyViolation, FeatureDisabled, type GatewayConfig } from './gateway';
import { Ledger } from './ledger';
import { PROMPTS } from './prompts';
import { officialText, publicFromPassage } from './publicText';
import { FakeBackend } from '../test/fakeBackend';
import { pack } from '../test/fixtures';

const passage = pack.requirements[0]!.passage;

let backend: FakeBackend;
let ledger: Ledger;
let privateValues: string[];
let role: 'caseworker' | 'editor';
let config: GatewayConfig;
let gateway: AIGateway;

beforeEach(() => {
  backend = new FakeBackend();
  ledger = new Ledger();
  privateValues = [];
  role = 'caseworker';
  config = { newsEnabled: true, diffModel: 'diff-model', newsModel: 'news-model', promptVersions: {} };
  gateway = new AIGateway({ backend, ledger, privateValues: () => privateValues, role: () => role, config: () => config });
});

describe('runPrivate (R1, R4)', () => {
  it('always requests ONLY_ON_DEVICE and returns the parsed value with the reported route', async () => {
    backend.reply = () => JSON.stringify({ verdict: 'PENDING', factIdsUsed: [], missingEvidence: 'Padrón' });
    const result = await gateway.runPrivate(PROMPTS.requirementJudge, [{ type: 'text', text: 'x' }]);
    expect(backend.requests[0]?.mode).toBe('ONLY_ON_DEVICE');
    expect(result.value.verdict).toBe('PENDING');
    expect(result.route).toBe('ON_DEVICE');
    expect(ledger.entries()[0]).toMatchObject({ promptId: 'P-03', dataClass: 'P', requestedMode: 'ONLY_ON_DEVICE', reportedRoute: 'ON_DEVICE', outcome: 'ok' });
  });

  it('degrades to LocalModelUnavailable, never to the cloud, when there is no local model', async () => {
    backend.device = 'unavailable';
    await expect(gateway.runPrivate(PROMPTS.requirementJudge, [{ type: 'text', text: 'x' }])).rejects.toBeInstanceOf(LocalModelUnavailable);
    expect(backend.cloudRequests()).toHaveLength(0);
    expect(ledger.entries()[0]?.outcome).toBe('error');
  });

  it('refuses a private result that Firebase reports as answered in the cloud', async () => {
    backend.forceRoute = 'IN_CLOUD';
    backend.reply = () => JSON.stringify({ verdict: 'MET', factIdsUsed: [], missingEvidence: '' });
    await expect(gateway.runPrivate(PROMPTS.requirementJudge, [{ type: 'text', text: 'x' }])).rejects.toBeInstanceOf(PolicyViolation);
    expect(ledger.entries()[0]).toMatchObject({ outcome: 'blocked', reportedRoute: 'IN_CLOUD' });
  });

  it('rejects output that does not match the schema', async () => {
    backend.reply = () => JSON.stringify({ verdict: 'NOT_MET', factIdsUsed: [], missingEvidence: '' });
    await expect(gateway.runPrivate(PROMPTS.requirementJudge, [{ type: 'text', text: 'x' }])).rejects.toBeInstanceOf(ModelOutputInvalid);
    expect(ledger.entries()[0]?.outcome).toBe('invalid-output');
  });

  it('refuses to run a prompt whose version differs from the pinned one', async () => {
    config.promptVersions = { 'P-03': '9.9.9' };
    await expect(gateway.runPrivate(PROMPTS.requirementJudge, [{ type: 'text', text: 'x' }])).rejects.toBeInstanceOf(FeatureDisabled);
    expect(backend.requests).toHaveLength(0);
  });
});

describe('explainPublic (R2)', () => {
  it('prefers the device and may use the cloud for public text', async () => {
    backend.device = 'unavailable';
    backend.reply = () => 'You must be 23 or older, with some exceptions.';
    const result = await gateway.explainPublic(publicFromPassage(passage));
    expect(backend.requests[0]?.mode).toBe('PREFER_ON_DEVICE');
    expect(result.route).toBe('IN_CLOUD');
  });

  it('blocks a cloud-capable request that contains a private value, before calling the model', async () => {
    privateValues = ['Limpiezas Ficticias'];
    await expect(gateway.explainPublic(officialText('Paid by Limpiezas Ficticias S.L.'))).rejects.toBeInstanceOf(PolicyViolation);
    expect(backend.requests).toHaveLength(0);
    expect(ledger.entries()[0]?.outcome).toBe('blocked');
  });

  it('matches private numbers in the forms people write them', async () => {
    privateValues = ['890.5'];
    await expect(gateway.explainPublic(officialText('an income of 890,50 euros'))).rejects.toBeInstanceOf(PolicyViolation);
  });

  it('rejects explanations over 80 words', async () => {
    backend.reply = () => 'word '.repeat(81);
    await expect(gateway.explainPublic(publicFromPassage(passage))).rejects.toBeInstanceOf(ModelOutputInvalid);
  });
});

describe('diffRuleVersions', () => {
  const diff = { unchanged: false, changes: [{ article: 'art. 11.2', kind: 'modified', before: 'a', after: 'b', summary: 'Margin changed.' }] };

  it('is for editors only', async () => {
    await expect(gateway.diffRuleVersions(officialText('a'), officialText('b'))).rejects.toBeInstanceOf(FeatureDisabled);
    expect(backend.requests).toHaveLength(0);
  });

  it('runs only in the cloud with a response schema and the configured model', async () => {
    role = 'editor';
    backend.reply = () => JSON.stringify(diff);
    const result = await gateway.diffRuleVersions(officialText('old text'), officialText('new text'));
    expect(backend.requests[0]).toMatchObject({ mode: 'ONLY_IN_CLOUD', cloudModel: 'diff-model' });
    expect(backend.requests[0]?.jsonSchema).toBeDefined();
    expect(result.value.changes[0]?.article).toBe('art. 11.2');
  });
});

describe('liveNews (R6)', () => {
  it('uses Google Search in the cloud and returns a display-only result', async () => {
    backend.reply = () => ({ text: 'News', grounding: { renderedContent: '<div>chips</div>', sources: [{ title: 'BOE', uri: 'https://www.boe.es' }] } });
    const news = await gateway.liveNews(publicFromPassage(passage));
    expect(backend.requests[0]).toMatchObject({ mode: 'ONLY_IN_CLOUD', googleSearch: true, cloudModel: 'news-model' });
    expect(news.text).toBe('News');
    expect(() => JSON.stringify(news)).toThrow();
  });

  it('keeps no grounded text in the ledger', async () => {
    backend.reply = () => ({ text: 'Secret-free but grounded text', grounding: { sources: [] } });
    await gateway.liveNews(publicFromPassage(passage));
    expect(JSON.stringify(ledger.entries())).not.toContain('grounded text');
  });

  it('is hidden when the kill switch is off', async () => {
    config.newsEnabled = false;
    await expect(gateway.liveNews(publicFromPassage(passage))).rejects.toBeInstanceOf(FeatureDisabled);
  });
});

describe('V3.1 verification gates', () => {
  it('rejects an unknown SDK inference source without treating it as cloud success', async()=>{
    backend.forceRoute='UNKNOWN';backend.reply=()=> 'Legal explanation.';
    await expect(gateway.demonstratePublicCloud()).rejects.toBeInstanceOf(PolicyViolation);
    expect(ledger.entries()[0]).toMatchObject({reportedRoute:'UNKNOWN',outcome:'blocked'});
  });
  it('public demonstration has fixed inputs and explicitly requests cloud inference',async()=>{
    backend.reply=()=> 'Public legal explanation.';
    await gateway.demonstratePublicCloud();
    expect(backend.requests[0]).toMatchObject({mode:'ONLY_IN_CLOUD'});
    expect(ledger.entries()[0]).toMatchObject({dataClass:'U',reportedRoute:'IN_CLOUD',outcome:'ok'});
  });
});
