import type { ModelBackend, ModelPart, ModelRequest, ModelResponse, Route } from './backend';
import type { Ledger, LedgerRecord } from './ledger';
import { PROMPTS, type PrivatePrompt, type PublicPrompt, type RuleDiff } from './prompts';
import { publicCloudDemoText, type PublicText } from './publicText';
import { EphemeralGrounded } from './ephemeral';
import { searchVariants } from './privateValues';

export class LocalModelUnavailable extends Error {
  override name = 'LocalModelUnavailable';
}
export class PolicyViolation extends Error {
  override name = 'PolicyViolation';
}
export class ModelOutputInvalid extends Error {
  override name = 'ModelOutputInvalid';
}
export class FeatureDisabled extends Error {
  override name = 'FeatureDisabled';
}
export class CloudCallFailed extends Error {
  override name = 'CloudCallFailed';
}

export type Result<T> = { value: T; route: Route; modelId: string; promptVersion: string; ledgerId: string };

export type GatewayConfig = {
  newsEnabled: boolean;
  diffModel: string;
  newsModel: string;
  /** Remote Config pins; a prompt whose shipped version differs is not run. */
  promptVersions: Readonly<Record<string, string>>;
};

export type Role = 'caseworker' | 'editor';

export type AIGatewayOptions = {
  backend: ModelBackend;
  ledger: Ledger;
  /** Current class P values of the session, for the R2 scanner. */
  privateValues: () => readonly string[];
  role: () => Role;
  config: () => GatewayConfig;
};

type AnyPrompt<T> = PrivatePrompt<T> | PublicPrompt<T>;

const textOf = (request: ModelRequest): string =>
  [request.system, ...request.parts.map((p) => (p.type === 'text' ? p.text : ''))].join('\n').toLowerCase();

/**
 * The only door to Firebase AI Logic. Routing is decided here, by data class, and
 * enforced in code (R1 to R6), not in prompts.
 */
export class AIGateway {
  constructor(private readonly options: AIGatewayOptions) {}

  deviceAvailability() {
    return this.options.backend.deviceAvailability();
  }

  prepareDevice(onProgress: (fraction: number) => void) {
    return this.options.backend.prepareDevice(onProgress);
  }

  /** Class P: ONLY_ON_DEVICE, and never a cloud fallback (R1, R4). */
  async runPrivate<T>(prompt: PrivatePrompt<T>, parts: readonly ModelPart[]): Promise<Result<T>> {
    const { result } = await this.call(prompt, this.request(prompt, 'ONLY_ON_DEVICE', parts));
    return result;
  }

  /** Class U: plain-language explanation of an official passage; device first. */
  async explainPublic(passage: PublicText): Promise<Result<string>> {
    const prompt = PROMPTS.passageExplain;
    const { result } = await this.call(prompt, this.request(prompt, 'PREFER_ON_DEVICE', [{ type: 'text', text: `Passage:\n${passage}` }]));
    return result;
  }

  /** Public judge demo: no argument means no household text can be inserted. */
  async demonstratePublicCloud(): Promise<Result<string>> {
    const prompt = PROMPTS.passageExplain;
    const { result } = await this.call(prompt, this.request(prompt,'ONLY_IN_CLOUD',[{type:'text',text:`Passage:\n${publicCloudDemoText()}`} ]));
    return result;
  }

  /** Class U, editors only: structured comparison of two official versions, in the cloud. */
  async diffRuleVersions(oldText: PublicText, newText: PublicText): Promise<Result<RuleDiff>> {
    if (this.options.role() !== 'editor') throw new FeatureDisabled('Comparing rule versions is for rule editors.');
    const prompt = PROMPTS.ruleDiff;
    const parts: ModelPart[] = [{ type: 'text', text: `OLD VERSION:\n${oldText}\n\nNEW VERSION:\n${newText}` }];
    const request = { ...this.request(prompt, 'ONLY_IN_CLOUD', parts), cloudModel: this.options.config().diffModel };
    const { result } = await this.call(prompt, request);
    return result;
  }

  /** Class U: grounded news, display-only (R6). */
  async liveNews(question: PublicText): Promise<EphemeralGrounded> {
    if (!this.options.config().newsEnabled) throw new FeatureDisabled('Live news is switched off.');
    const prompt = PROMPTS.ruleNews;
    const request = {
      ...this.request(prompt, 'ONLY_IN_CLOUD', [{ type: 'text', text: question }]),
      googleSearch: true,
      cloudModel: this.options.config().newsModel,
    };
    const { result, response } = await this.call(prompt, request);
    return new EphemeralGrounded(result.value, response.grounding?.renderedContent, response.grounding?.sources ?? []);
  }

  private request<T>(prompt: AnyPrompt<T>, mode: ModelRequest['mode'], parts: readonly ModelPart[]): ModelRequest {
    return { mode, system: prompt.system, parts, ...(prompt.jsonSchema ? { jsonSchema: prompt.jsonSchema } : {}) };
  }

  private findPrivateValue(request: ModelRequest): string | undefined {
    const haystack = textOf(request);
    return this.options.privateValues().flatMap(searchVariants).find((variant) => haystack.includes(variant));
  }

  private async call<T>(prompt: AnyPrompt<T>, request: ModelRequest): Promise<{ result: Result<T>; response: ModelResponse }> {
    const base = { promptId: prompt.id, promptVersion: prompt.version, task: prompt.task, dataClass: prompt.dataClass, requestedMode: request.mode };
    const log = (entry: Omit<LedgerRecord, keyof typeof base>) => this.options.ledger.record({ ...base, ...entry });

    const pinned = this.options.config().promptVersions[prompt.id];
    if (pinned !== undefined && pinned !== prompt.version) {
      log({ reportedRoute: null, modelId: null, outcome: 'blocked', note: `Pinned version ${pinned}` });
      throw new FeatureDisabled(`${prompt.id} is pinned to version ${pinned}; this build has ${prompt.version}.`);
    }
    if (prompt.dataClass === 'P' && request.mode !== 'ONLY_ON_DEVICE') {
      log({ reportedRoute: null, modelId: null, outcome: 'blocked', note: 'Private prompt with a cloud-capable mode' });
      throw new PolicyViolation('Private prompts run only on the device.');
    }
    if (request.mode !== 'ONLY_ON_DEVICE' && request.parts.some(p=>p.type==='image')) {
      log({reportedRoute:null,modelId:null,outcome:'blocked',note:'Images are never cloud-capable'});
      throw new PolicyViolation('Images must stay on the device.');
    }
    if (request.mode !== 'ONLY_ON_DEVICE' && this.findPrivateValue(request) !== undefined) {
      log({ reportedRoute: null, modelId: null, outcome: 'blocked', note: 'A private value was found in a cloud-capable request' });
      throw new PolicyViolation('This request contains a value from the private session, so it was not sent.');
    }

    let response: ModelResponse;
    try {
      response = await this.options.backend.generate(request);
    } catch (error) {
      log({ reportedRoute: null, modelId: null, outcome: 'error', note: error instanceof Error ? error.name : 'Error' });
      if (prompt.dataClass === 'P') throw new LocalModelUnavailable('The on-device model is not available.', { cause: error });
      throw new CloudCallFailed('The cloud call failed.', { cause: error });
    }

    const reported = { reportedRoute: response.route, modelId: response.modelId };
    if (response.route === 'UNKNOWN') { log({...reported,outcome:'blocked',note:'Unverified inference route'}); throw new PolicyViolation('Unverified inference route.'); }
    if (prompt.dataClass === 'P' && response.route !== 'ON_DEVICE') {
      log({ ...reported, outcome: 'blocked', note: 'Private result reported from the cloud; discarded' });
      throw new PolicyViolation('A private task was answered in the cloud; the answer was discarded.');
    }

    if (request.mode === 'ONLY_IN_CLOUD' && response.route !== 'IN_CLOUD') {
      log({...reported,outcome:'blocked',note:'Unexpected route for cloud-only request'});
      throw new PolicyViolation('Unexpected route for a cloud-only task.');
    }
    let value: T;
    try {
      value = prompt.parse(response.text);
    } catch (error) {
      log({ ...reported, outcome: 'invalid-output' });
      throw new ModelOutputInvalid(`${prompt.id} returned output that failed validation.`, { cause: error });
    }
    const entry = log({ ...reported, outcome: 'ok' });
    return { result: { value, route: response.route, modelId: response.modelId, promptVersion: prompt.version, ledgerId: entry.id }, response };
  }
}
