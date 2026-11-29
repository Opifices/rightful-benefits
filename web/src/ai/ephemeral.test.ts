import { describe, expect, it } from 'vitest';
import { EphemeralGrounded, GroundedPersistenceError } from './ephemeral';

describe('EphemeralGrounded (R6)', () => {
  const news = new EphemeralGrounded('Grounded text', '<div>chips</div>', [{ title: 'BOE', uri: 'https://www.boe.es' }]);

  it('exposes its content for rendering', () => {
    expect(news.text).toBe('Grounded text');
    expect(news.sources).toHaveLength(1);
  });

  it('cannot be serialized to storage or logs', () => {
    expect(() => JSON.stringify(news)).toThrow(GroundedPersistenceError);
    expect(() => JSON.stringify({ wrapped: news })).toThrow(GroundedPersistenceError);
  });

  it('does not leak its content through string conversion', () => {
    expect(String(news)).not.toContain('Grounded text');
  });
});
