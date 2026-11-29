import type { Firestore } from 'firebase/firestore';
import bundledPackJson from '../../../shared/rule-packs/es-ley-19-2021.2026.2.json';
import { parseRulePack, type RulePack } from '../domain/pack';

export type LoadedPack = { pack: RulePack; origin: 'firestore' | 'firestore-cache' | 'bundled'; retrievedAt: string; sha256: string | null };

export const BUNDLED_PACK_ID = 'es-ley-19-2021';

export const sha256Hex = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
};

export const bundledPack = (): LoadedPack => ({
  pack: parseRulePack(bundledPackJson),
  origin: 'bundled',
  retrievedAt: bundledPackJson.publishedAt,
  sha256: null,
});

/**
 * Latest published, reviewed version (ADR-009). Packs are stored as JSON text because
 * JsonLogic can nest arrays, which Firestore fields cannot. The hash is checked on read.
 */
export const loadLatestPack = async (db: Firestore | null, packId = BUNDLED_PACK_ID): Promise<LoadedPack> => {
  if (!db || import.meta.env.MODE === 'manual') return bundledPack();
  try {
    const {collection, getDocs, limit, orderBy, query} = await import('firebase/firestore');
    const snapshot = await Promise.race([getDocs(query(collection(db, 'rulePacks', packId, 'versions'), orderBy('publishedAt', 'desc'), limit(1))),new Promise<never>((_,reject)=>setTimeout(()=>reject(Error('Pack load timeout')),3500))]);
    const latest = snapshot.docs[0];
    if (!latest) return bundledPack();
    const data = latest.data() as { packJson?: unknown; sha256?: unknown };
    if (typeof data.packJson !== 'string' || data.sha256 !== (await sha256Hex(data.packJson))) return bundledPack();
    const pack = parseRulePack(JSON.parse(data.packJson));
    if (pack.packId !== packId || pack.version !== latest.id) return bundledPack();
    const [year,rev]=pack.version.split('.').map(Number);
    const [baseYear,baseRev]=bundledPackJson.version.split('.').map(Number);
    if (year!==baseYear || rev===undefined || baseRev===undefined || rev<baseRev) return bundledPack();
    return {
      pack,
      origin: snapshot.metadata.fromCache ? 'firestore-cache' : 'firestore',
      retrievedAt: new Date().toISOString().slice(0, 10),
      sha256: data.sha256,
    };
  } catch (error) {
    console.warn('Using the bundled rule pack:', error);
    return bundledPack();
  }
};

