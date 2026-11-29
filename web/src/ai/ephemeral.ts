import type { GroundingSource } from './backend';

export class GroundedPersistenceError extends Error {
  override name = 'GroundedPersistenceError';
  constructor() {
    super('Grounded results are display-only and must not be stored, logged or turned into rules (R6).');
  }
}

/**
 * A grounded answer, rendered once for the person who asked. Its fields are private and
 * it refuses serialization, so it cannot reach storage, logs or a rule pack by accident.
 */
export class EphemeralGrounded {
  readonly #text: string;
  readonly #searchEntryPointHtml: string | undefined;
  readonly #sources: readonly GroundingSource[];

  constructor(text: string, searchEntryPointHtml: string | undefined, sources: readonly GroundingSource[]) {
    this.#text = text;
    this.#searchEntryPointHtml = searchEntryPointHtml;
    this.#sources = sources;
  }

  get text(): string {
    return this.#text;
  }

  /** Google Search suggestions, to be shown in a shadow root as the grounding terms require. */
  get searchEntryPointHtml(): string | undefined {
    return this.#searchEntryPointHtml;
  }

  get sources(): readonly GroundingSource[] {
    return this.#sources;
  }

  toJSON(): never {
    throw new GroundedPersistenceError();
  }

  toString(): string {
    return '[EphemeralGrounded: display-only]';
  }
}
