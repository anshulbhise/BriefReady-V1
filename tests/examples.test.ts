import { describe, expect, it } from 'vitest';
import { EXAMPLE_REQUESTS } from '../src/data/examples';
import fixtures from './fixtures/requests.json';

describe('EXAMPLE_REQUESTS', () => {
  it('contains 4 examples taken verbatim from tests/fixtures/requests.json', () => {
    expect(EXAMPLE_REQUESTS).toHaveLength(4);
    for (const example of EXAMPLE_REQUESTS) {
      const fixture = fixtures.find((entry) => entry.id === example.id);
      expect(fixture).toBeDefined();
      expect(example.request).toBe(fixture?.request);
    }
  });
});
