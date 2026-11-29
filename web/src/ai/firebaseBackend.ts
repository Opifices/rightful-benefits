/**
 * The only module that imports Firebase AI Logic. It turns a ModelRequest into a hybrid
 * GenerativeModel call and reports the route Firebase actually used (inferenceSource).
 */
import type { FirebaseApp } from 'firebase/app';
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource,
  type AI,
  type GenerateContentResponse,
  type HybridParams,
  type LanguageModelCreateOptions,
  type Part,
} from 'firebase/ai';
import type { DeviceAvailability, ModelBackend, ModelRequest, ModelResponse } from './backend';

export const ON_DEVICE_MODEL_ID = 'gemini-nano (Chrome built-in)';

const MODES = {
  ONLY_ON_DEVICE: InferenceMode.ONLY_ON_DEVICE,
  PREFER_ON_DEVICE: InferenceMode.PREFER_ON_DEVICE,
  ONLY_IN_CLOUD: InferenceMode.ONLY_IN_CLOUD,
} as const;

/** Spanish documents in, English answers out; the Prompt API accepts both languages. */
const createOptions = (system: string, withImage: boolean): LanguageModelCreateOptions => ({
  expectedInputs: [{ type: 'text', languages: ['en', 'es'] }, ...(withImage ? [{ type: 'image' as const }] : [])],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
  // The on-device adapter ignores systemInstruction, so the instructions go in a system prompt.
  initialPrompts: [{ role: 'system', content: [{ type: 'text', value: system }] }],
});

const toParts = (request: ModelRequest): Part[] =>
  request.parts.map((part): Part =>
    part.type === 'text'
      ? { type: 'text', text: part.text }
      : { type: 'inlineData', inlineData: { mimeType: part.mimeType, data: part.base64 } },
  );

const groundingOf = (response: GenerateContentResponse): ModelResponse['grounding'] => {
  const metadata = response.candidates?.[0]?.groundingMetadata;
  if (!metadata) return undefined;
  const sources = (metadata.groundingChunks ?? []).flatMap((chunk) =>
    chunk.web?.uri ? [{ title: chunk.web.title ?? chunk.web.uri, uri: chunk.web.uri }] : [],
  );
  const renderedContent = metadata.searchEntryPoint?.renderedContent;
  return { sources, ...(renderedContent ? { renderedContent } : {}) };
};

type ChromeLanguageModel = { availability(options?: LanguageModelCreateOptions): Promise<DeviceAvailability> };

export class FirebaseModelBackend implements ModelBackend {
  private readonly ai: AI;

  constructor(app: FirebaseApp, private readonly defaultCloudModel: string) {
    this.ai = getAI(app, { backend: new GoogleAIBackend() });
  }

  async deviceAvailability(): Promise<DeviceAvailability> {
    const languageModel = (globalThis as { LanguageModel?: ChromeLanguageModel }).LanguageModel;
    if (!languageModel) return 'unavailable';
    try {
      return await languageModel.availability(createOptions('', true));
    } catch {
      return 'unavailable';
    }
  }

  async prepareDevice(onProgress: (fraction: number) => void): Promise<void> {
    const model = getGenerativeModel(this.ai, { mode: InferenceMode.ONLY_ON_DEVICE, onDeviceParams: { createOptions: createOptions('', true) } });
    await model.initializeDeviceModel(onProgress);
  }

  async generate(request: ModelRequest): Promise<ModelResponse> {
    const withImage = request.parts.some((p) => p.type === 'image');
    const cloudModel = request.cloudModel ?? this.defaultCloudModel;
    const params: HybridParams = {
      mode: MODES[request.mode],
      ...(request.mode === 'ONLY_IN_CLOUD'
        ? {}
        : {
            onDeviceParams: {
              createOptions: createOptions(request.system, withImage),
              ...(request.jsonSchema ? { promptOptions: { responseConstraint: request.jsonSchema } } : {}),
            },
          }),
      inCloudParams: {
        model: cloudModel,
        systemInstruction: request.system,
        ...(request.jsonSchema ? { generationConfig: { responseMimeType: 'application/json', responseJsonSchema: request.jsonSchema } } : {}),
        ...(request.googleSearch ? { tools: [{ googleSearch: {} }] } : {}),
      },
    };
    const { response } = await getGenerativeModel(this.ai, params).generateContent(toParts(request));
    const route = response.inferenceSource === InferenceSource.ON_DEVICE ? 'ON_DEVICE' : response.inferenceSource === InferenceSource.IN_CLOUD ? 'IN_CLOUD' : 'UNKNOWN';
    const grounding = groundingOf(response);
    return {
      text: response.text(),
      route,
      modelId: route === 'ON_DEVICE' ? ON_DEVICE_MODEL_ID : route === 'IN_CLOUD' ? cloudModel : 'unknown',
      ...(grounding ? { grounding } : {}),
    };
  }
}
