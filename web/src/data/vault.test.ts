import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { SessionVault } from './vault';

const session = { profile: { 'applicant.age': { value: 34, provenance: 'stated' } }, notes: 'synthetic' };

describe('SessionVault', () => {
  it('round-trips a session encrypted with AES-GCM', async () => {
    const vault = new SessionVault(`test-${crypto.randomUUID()}`);
    await vault.save(session);
    expect(await vault.load()).toEqual(session);
  });

  it('stores ciphertext, not the session', async () => {
    const vault = new SessionVault(`test-${crypto.randomUUID()}`);
    await vault.save(session);
    const raw = await vault.rawRecordForTests();
    expect(JSON.stringify(Array.from(new Uint8Array(raw?.ciphertext ?? new ArrayBuffer(0))))).not.toContain('synthetic');
    expect(new TextDecoder().decode(raw?.ciphertext)).not.toContain('synthetic');
  });

  it('wipes the key and the data in one action', async () => {
    const vault = new SessionVault(`test-${crypto.randomUUID()}`);
    await vault.save(session);
    await vault.wipe();
    expect(await vault.load()).toBeNull();
  });

  it('returns null when nothing was saved', async () => {
    expect(await new SessionVault(`test-${crypto.randomUUID()}`).load()).toBeNull();
  });
});
