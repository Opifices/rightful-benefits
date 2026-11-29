import { AIGateway, type Role } from '../ai/gateway';
import { Ledger } from '../ai/ledger';
import type { FirebaseServices } from '../data/firebase';
import { loadLatestPack, type LoadedPack } from '../data/packRepository';

export type Services = {
  firebase: FirebaseServices | null;
  gateway: AIGateway | null;
  ledger: Ledger;
  loaded: LoadedPack;
  setPrivateValues: (values: readonly string[]) => void;
  setRole: (role: Role) => void;
};

export const createServices = async (): Promise<Services> => {
  let firebase: FirebaseServices | null = null;
  let gateway: AIGateway | null = null;
  const ledger = new Ledger();
  let privateValues: readonly string[] = [];
  let role: Role = 'caseworker';
  const env = import.meta.env;
  if (import.meta.env.MODE !== 'manual' && env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID && env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY) {
    try {
      const sdk = await import('../data/firebase');
      const { FirebaseModelBackend } = await import('../ai/firebaseBackend');
      const configured = sdk.initFirebase();
      if (configured) {
        await Promise.race([sdk.refreshRemoteConfig(configured.remoteConfig), new Promise<void>(resolve => setTimeout(resolve,3000))]);
        gateway = new AIGateway({backend: new FirebaseModelBackend(configured.app, sdk.DEFAULT_CLOUD_MODEL), ledger, privateValues: () => privateValues, role: () => role, config: () => sdk.readGatewayConfig(configured.remoteConfig)});
        firebase = configured;
      }
    } catch { /* fail closed to manual mode */ }
  }
  return {
    firebase, gateway, ledger,
    loaded: await loadLatestPack(firebase?.db ?? null),
    setPrivateValues: (v) => { privateValues = v; },
    setRole: (r) => { role = r; },
  };
};
