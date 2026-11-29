import type { RequestedMode, Route } from './backend';

/**
 * Local log of calls made through the AI Gateway (R3). It records metadata only, never
 * prompts or answers, and claims no more than it observes: other network traffic is
 * out of its sight, which is why the demo pairs it with a network capture.
 */
export type LedgerOutcome = 'ok' | 'error' | 'blocked' | 'invalid-output';

export type LedgerEntry = {
  id: string;
  at: string;
  promptId: string;
  promptVersion: string;
  task: string;
  dataClass: 'P' | 'U';
  requestedMode: RequestedMode;
  reportedRoute: Route | null;
  modelId: string | null;
  outcome: LedgerOutcome;
  note?: string;
};

export type LedgerRecord = Omit<LedgerEntry, 'id' | 'at'>;

export class Ledger {
  #entries: readonly LedgerEntry[] = [];
  readonly #listeners = new Set<() => void>();

  constructor(private readonly now: () => Date = () => new Date()) {}

  record(entry: LedgerRecord): LedgerEntry {
    const full: LedgerEntry = { id: crypto.randomUUID(), at: this.now().toISOString(), ...entry };
    this.#entries = [...this.#entries, full];
    this.#listeners.forEach((listener) => listener());
    return full;
  }

  /** Stable between changes, so React can subscribe with useSyncExternalStore. */
  entries = (): readonly LedgerEntry[] => this.#entries;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  clear(): void {
    this.#entries = [];
    this.#listeners.forEach((listener) => listener());
  }
}
