import type { DeviceAvailability, ModelBackend, ModelRequest, ModelResponse } from '../ai/backend';

type Reply = (request: ModelRequest) => Partial<ModelResponse> | string;

/** Records every request; answers like Firebase would route it. */
export class FakeBackend implements ModelBackend {
  readonly requests: ModelRequest[] = [];
  device: DeviceAvailability = 'available';
  reply: Reply = () => '';
  /** Simulates a routing bug in the SDK: report this route whatever was requested. */
  forceRoute: ModelResponse['route'] | null = null;

  async deviceAvailability(): Promise<DeviceAvailability> {
    return this.device;
  }

  async prepareDevice(onProgress: (fraction: number) => void): Promise<void> {
    onProgress(1);
    this.device = 'available';
  }

  async generate(request: ModelRequest): Promise<ModelResponse> {
    this.requests.push(structuredClone(request));
    const onDevice = this.device === 'available';
    if (request.mode === 'ONLY_ON_DEVICE' && !onDevice) throw new Error('Inference mode is ONLY_ON_DEVICE, but an on-device model is not available.');
    const route = this.forceRoute ?? (request.mode === 'ONLY_IN_CLOUD' || !onDevice ? 'IN_CLOUD' : 'ON_DEVICE');
    const answer = this.reply(request);
    const partial = typeof answer === 'string' ? { text: answer } : answer;
    return { text: '', modelId: route === 'ON_DEVICE' ? 'gemini-nano' : 'cloud-model', ...partial, route };
  }

  cloudRequests(): ModelRequest[] {
    return this.requests.filter((r) => r.mode !== 'ONLY_ON_DEVICE');
  }
}
