/**
 * Test Setup
 *
 * This file runs before each test file.
 * Use it to configure global mocks and test utilities.
 *
 * Teaching point: Having a central setup file ensures consistent test
 * environment across all tests. This is where you mock browser APIs
 * that aren't available in Node.js/happy-dom.
 */

import { vi } from 'vitest';

/**
 * Mock crypto.randomUUID()
 *
 * Teaching point: Our code uses crypto.randomUUID() for generating line IDs.
 * In tests, we want PREDICTABLE UUIDs for easier assertions.
 * This mock creates sequential UUIDs like 'test-uuid-0', 'test-uuid-1', etc.
 */
let uuidCounter = 0;

// Reset counter before each test to ensure isolation
beforeEach(() => {
  uuidCounter = 0;
});

// Mock crypto.randomUUID globally
vi.stubGlobal('crypto', {
  randomUUID: () => `test-uuid-${uuidCounter++}`
});

/**
 * Mock console.warn/error to keep test output clean
 * But still capture them for assertions when needed
 *
 * Teaching point: Noisy console output makes it hard to see test failures.
 * We suppress it by default but you can still assert on warnings.
 */
const originalWarn = console.warn;
const originalError = console.error;

beforeAll(() => {
  console.warn = vi.fn();
  console.error = vi.fn();
});

afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});
