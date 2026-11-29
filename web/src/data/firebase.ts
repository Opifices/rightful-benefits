import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore';
import { fetchAndActivate, getRemoteConfig, getValue, type RemoteConfig } from 'firebase/remote-config';
import { getAuth, type Auth } from 'firebase/auth';
import type { GatewayConfig } from '../ai/gateway';

export type FirebaseServices = { app: FirebaseApp; db: Firestore; auth: Auth; remoteConfig: RemoteConfig };

export const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash-lite';

const REMOTE_DEFAULTS = {
  diff_model: DEFAULT_CLOUD_MODEL,
  news_model: DEFAULT_CLOUD_MODEL,
  news_enabled: false,
  prompt_versions: '{}',
};

const env = import.meta.env;

/** Null when the build has no Firebase config: the app then runs rules only, with the bundled pack. */
export const initFirebase = (): FirebaseServices | null => {
  const config = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  };
  if (!config.apiKey || !config.projectId || !config.appId) return null;

  if (env.DEV && env.VITE_APPCHECK_DEBUG === 'true') {
    // Prints a debug token to the console for registration. Tokens are never committed.
    (self as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  }
  const siteKey = env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
  if (!siteKey) return null;
  const app = initializeApp(config);
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true });
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  const remoteConfig = getRemoteConfig(app);
  remoteConfig.defaultConfig = REMOTE_DEFAULTS;
  remoteConfig.settings.minimumFetchIntervalMillis = 60 * 60 * 1000;
  return { app, db, auth: getAuth(app), remoteConfig };
};

const parsePins = (raw: string): Record<string, string> => {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object') return {};
    return Object.fromEntries(Object.entries(parsed).filter((e): e is [string, string] => typeof e[1] === 'string'));
  } catch {
    return {};
  }
};

export const readGatewayConfig = (remoteConfig: RemoteConfig | null): GatewayConfig => {
  if (!remoteConfig) return { newsEnabled: false, diffModel: DEFAULT_CLOUD_MODEL, newsModel: DEFAULT_CLOUD_MODEL, promptVersions: {} };
  return {
    newsEnabled: false,
    diffModel: getValue(remoteConfig, 'diff_model').asString(),
    newsModel: getValue(remoteConfig, 'news_model').asString(),
    promptVersions: parsePins(getValue(remoteConfig, 'prompt_versions').asString()),
  };
};

/** Offline is normal: keep the defaults or the last activated values. */
export const refreshRemoteConfig = async (remoteConfig: RemoteConfig): Promise<void> => {
  try {
    await fetchAndActivate(remoteConfig);
  } catch {
    /* offline */
  }
};
