/**
 * The seam between the gateway and Firebase AI Logic. Production uses
 * firebaseBackend.ts (the only file that imports firebase/ai); tests use a fake.
 */
export type Route = 'ON_DEVICE' | 'IN_CLOUD' | 'UNKNOWN';

export type RequestedMode = 'ONLY_ON_DEVICE' | 'PREFER_ON_DEVICE' | 'ONLY_IN_CLOUD';

export type ModelPart =
  | { type: 'text'; text: string }
  | { type: 'image'; mimeType: 'image/jpeg' | 'image/png'; base64: string };

export type ModelRequest = {
  mode: RequestedMode;
  system: string;
  parts: readonly ModelPart[];
  /** JSON Schema for structured output: responseConstraint on device, responseJsonSchema in the cloud. */
  jsonSchema?: Record<string, unknown>;
  googleSearch?: boolean;
  cloudModel?: string;
};

export type GroundingSource = { title: string; uri: string };

export type ModelResponse = {
  text: string;
  /** As reported by Firebase (response.inferenceSource), not as requested. */
  route: Route;
  modelId: string;
  grounding?: { renderedContent?: string; sources: GroundingSource[] };
};

export type DeviceAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable';

export interface ModelBackend {
  deviceAvailability(): Promise<DeviceAvailability>;
  /** Must be called from a user gesture: it may start a multi-gigabyte download. */
  prepareDevice(onProgress: (fraction: number) => void): Promise<void>;
  generate(request: ModelRequest): Promise<ModelResponse>;
}
