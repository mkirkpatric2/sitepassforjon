/**
 * Smoke Test
 *
 * A quick sanity check that the test infrastructure works.
 * If this fails, there's a configuration problem.
 *
 * Teaching point: Smoke tests verify your test setup before diving into
 * complex tests. Delete this file once you have real tests running.
 */

import { describe, it, expect } from 'vitest';

describe('Test Infrastructure', () => {
  it('should run a basic test', () => {
    expect(1 + 1).toBe(2);
  });

  it('should have access to mocked crypto.randomUUID', () => {
    // Our setup.ts mocks this to return predictable UUIDs
    const uuid1 = crypto.randomUUID();
    const uuid2 = crypto.randomUUID();

    expect(uuid1).toBe('test-uuid-0');
    expect(uuid2).toBe('test-uuid-1');
  });

  it('should support async tests', async () => {
    const promise = Promise.resolve('success');
    await expect(promise).resolves.toBe('success');
  });
});
