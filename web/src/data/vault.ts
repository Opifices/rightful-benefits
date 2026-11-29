/**
 * Encrypted local storage for a session the family agreed to keep. The AES-GCM key is
 * generated as non-extractable and lives in IndexedDB, so its bytes are never readable
 * by script. Sessions are ephemeral unless saved; wipe() deletes key and data together.
 */
type EncryptedRecord = { iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer; savedAt: string };

const KEY_STORE = 'keys';
const DATA_STORE = 'sessions';
const RECORD_ID = 'current';

const promisify = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export class SessionVault {
  constructor(private readonly dbName = 'rightful-vault') {}

  async save(session: unknown): Promise<void> { return this.exclusive(()=>this.saveUnlocked(session)); }

  private async saveUnlocked(session: unknown): Promise<void> {
    const key = (await this.readKey()) ?? (await this.createKey());
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = new TextEncoder().encode(JSON.stringify(session));
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
    const record: EncryptedRecord = { iv, ciphertext, savedAt: new Date().toISOString() };
    await this.put(DATA_STORE, record);
  }

  async load(): Promise<unknown | null> { return this.exclusive(()=>this.loadUnlocked()); }

  private async loadUnlocked(): Promise<unknown | null> {
    const key = await this.readKey();
    const record = await this.get<EncryptedRecord>(DATA_STORE);
    if (!key || !record) return null;
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv }, key, record.ciphertext);
    return JSON.parse(new TextDecoder().decode(plaintext)) as unknown;
  }

  async wipe(): Promise<void> { return this.exclusive(()=>this.wipeUnlocked()); }

  private async wipeUnlocked(): Promise<void> {
    const db = await this.open();
    db.close();
    await new Promise<void>((resolve,reject)=>{const request=indexedDB.deleteDatabase(this.dbName);request.onsuccess=()=>resolve();request.onerror=()=>reject(request.error);request.onblocked=()=>reject(Error('Deletion blocked by another tab; close other Rightful tabs and retry.'));});
  }

  private async exclusive<T>(task:()=>Promise<T>): Promise<T> {
    // Web Locks serialize read/write/delete across same-origin tabs on supported Chrome.
    if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request(`rightful-vault:${this.dbName}`,task);
    // Unit tests / other environments lack Web Locks; still serialize within this instance.
    const pending=this.queue.then(task,task);this.queue=pending.then(()=>undefined,()=>undefined);return pending;
  }
  private queue:Promise<unknown>=Promise.resolve();

  /** Test hook: the stored record, to check that only ciphertext is at rest. */
  async rawRecordForTests(): Promise<EncryptedRecord | undefined> {
    return this.get<EncryptedRecord>(DATA_STORE);
  }

  private async createKey(): Promise<CryptoKey> {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await this.put(KEY_STORE, key);
    return key;
  }

  private readKey(): Promise<CryptoKey | undefined> {
    return this.get<CryptoKey>(KEY_STORE);
  }

  private open(): Promise<IDBDatabase> {
    const request = indexedDB.open(this.dbName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(KEY_STORE);
      request.result.createObjectStore(DATA_STORE);
    };
    return promisify(request).then(db=>{db.onversionchange=()=>db.close();return db;});
  }

  private async get<T>(store: string): Promise<T | undefined> {
    const db = await this.open();
    try {
      return (await promisify(db.transaction(store, 'readonly').objectStore(store).get(RECORD_ID))) as T | undefined;
    } finally {
      db.close();
    }
  }

  private async put(store: string, value: unknown): Promise<void> {
    const db = await this.open();
    try {
      await new Promise<void>((resolve,reject)=>{ const tx=db.transaction(store,'readwrite');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error ?? Error('Storage transaction aborted'));tx.objectStore(store).put(value,RECORD_ID); });
    } finally {
      db.close();
    }
  }
}
