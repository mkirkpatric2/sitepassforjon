/**
 * Validation Utilities - Unit Tests
 *
 * Teaching points demonstrated in this file:
 * 1. AAA pattern: Arrange → Act → Assert
 * 2. Descriptive test names that explain WHAT and WHY
 * 3. Testing edge cases, not just happy paths
 * 4. Using fixtures to avoid repetitive setup
 * 5. Grouping related tests with describe blocks
 */

import { describe, it, expect } from 'vitest';
import {
  validateClip,
  validateLine,
  checkUnreachableLines,
  checkInfiniteLoops,
  checkActorTextures,
  getIssuesForLine,
  lineHasErrors,
  lineHasWarnings
} from './validation';
import {
  testClips,
  testLines,
  testRegistries,
  testAssetCheckers,
  createTestClip,
  createTestLine,
  createMockAssetChecker
} from '@/test/fixtures';

// ============================================
// validateLine Tests
// ============================================

describe('validateLine', () => {
  /**
   * Teaching point: Group related tests under a "describe" block.
   * This makes test output more readable and tests easier to find.
   */

  describe('text validation', () => {
    it('should return error when text is empty', () => {
      // ARRANGE: Set up test data using fixtures
      const line = testLines.emptyText();
      const clip = createTestClip({ lines: [line] });
      const registry = testRegistries.empty();

      // ACT: Call the function under test
      const issues = validateLine(line, clip, registry);

      // ASSERT: Verify the result
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatchObject({
        severity: 'error',
        field: 'text',
        message: 'Dialog text is required'
      });
    });

    it('should return error when text is only whitespace', () => {
      const line = createTestLine({ text: '   \n\t  ' });
      const clip = createTestClip({ lines: [line] });
      const registry = testRegistries.empty();

      const issues = validateLine(line, clip, registry);

      expect(issues.some(i => i.field === 'text' && i.severity === 'error')).toBe(true);
    });

    it('should NOT return error when text has content', () => {
      const line = testLines.basic();
      const clip = createTestClip({ lines: [line] });
      const registry = testRegistries.empty();

      const issues = validateLine(line, clip, registry);

      expect(issues.filter(i => i.field === 'text')).toHaveLength(0);
    });
  });

  describe('nextId validation', () => {
    it('should return error when nextId references non-existent line', () => {
      const line = createTestLine({ nextId: 'does-not-exist' });
      const clip = createTestClip({ lines: [line] });
      const registry = testRegistries.empty();

      const issues = validateLine(line, clip, registry);

      expect(issues.some(i =>
        i.field === 'nextId' &&
        i.severity === 'error' &&
        i.message.includes('does not exist')
      )).toBe(true);
    });

    it('should NOT return error when nextId references valid line', () => {
      const line1 = createTestLine({ id: 'line-1', nextId: 'line-2' });
      const line2 = createTestLine({ id: 'line-2', nextId: null });
      const clip = createTestClip({ lines: [line1, line2] });
      const registry = testRegistries.empty();

      const issues = validateLine(line1, clip, registry);

      expect(issues.filter(i => i.field === 'nextId')).toHaveLength(0);
    });

    it('should NOT return error when nextId is null (end of dialog)', () => {
      const line = createTestLine({ nextId: null });
      const clip = createTestClip({ lines: [line] });
      const registry = testRegistries.empty();

      const issues = validateLine(line, clip, registry);

      expect(issues.filter(i => i.field === 'nextId')).toHaveLength(0);
    });
  });

  describe('choices validation', () => {
    it('should return error when choice count does not match target count', () => {
      const line = testLines.mismatchedChoices();
      const clip = createTestClip({ lines: [line] });
      const registry = testRegistries.empty();

      const issues = validateLine(line, clip, registry);

      expect(issues.some(i =>
        i.field === 'choices' &&
        i.severity === 'error' &&
        i.message.includes("doesn't match")
      )).toBe(true);
    });

    it('should return error when choice target does not exist', () => {
      const line = createTestLine({
        choices: ['Option A'],
        choiceTargetIds: ['nonexistent']
      });
      const clip = createTestClip({ lines: [line] });
      const registry = testRegistries.empty();

      const issues = validateLine(line, clip, registry);

      expect(issues.some(i =>
        i.field.includes('choiceTargetIds') &&
        i.severity === 'error'
      )).toBe(true);
    });

    it('should return warning when choice text is empty', () => {
      const target = createTestLine({ id: 'target' });
      const line = createTestLine({
        choices: ['Valid', ''],  // Second choice is empty
        choiceTargetIds: ['target', 'target']
      });
      const clip = createTestClip({ lines: [line, target] });
      const registry = testRegistries.empty();

      const issues = validateLine(line, clip, registry);

      // Should be a warning, not an error (non-blocking)
      expect(issues.some(i =>
        i.field === 'choices[1]' &&
        i.severity === 'warning' &&
        i.message.includes('empty')
      )).toBe(true);
    });

    it('should NOT return issues when choices are valid', () => {
      const target1 = createTestLine({ id: 'target-1' });
      const target2 = createTestLine({ id: 'target-2' });
      const line = testLines.withChoices(['target-1', 'target-2']);
      const clip = createTestClip({ lines: [line, target1, target2] });
      const registry = testRegistries.empty();

      const issues = validateLine(line, clip, registry);

      // No choice-related issues
      expect(issues.filter(i => i.field.includes('choice'))).toHaveLength(0);
    });
  });

  describe('actor validation', () => {
    it('should return warning when actor not in registry', () => {
      const line = testLines.withActors(); // has actor 'hero'
      const clip = createTestClip({ lines: [line] });
      const registry = testRegistries.empty(); // No actors!

      const issues = validateLine(line, clip, registry);

      expect(issues.some(i =>
        i.field.includes('actors') &&
        i.severity === 'warning' &&
        i.message.includes('not found')
      )).toBe(true);
    });

    it('should NOT return warning when actor exists in registry', () => {
      const line = testLines.withActors(); // has actor 'hero'
      const clip = createTestClip({ lines: [line] });
      const registry = testRegistries.standard(); // Has 'hero'

      const issues = validateLine(line, clip, registry);

      expect(issues.filter(i =>
        i.field.includes('actors') &&
        i.message.includes('not found')
      )).toHaveLength(0);
    });

    it('should return warning when actor position is outside bounds', () => {
      const line = createTestLine({
        actors: [{
          id: 'hero',
          action: 'show',
          x: 1.5,  // Out of bounds! (should be 0-1)
          y: -0.2, // Out of bounds!
          transition: 'instant',
          duration: 0.3
        }]
      });
      const clip = createTestClip({ lines: [line] });
      const registry = testRegistries.standard();

      const issues = validateLine(line, clip, registry);

      expect(issues.some(i =>
        i.severity === 'warning' &&
        i.message.includes('outside normalized bounds')
      )).toBe(true);
    });
  });
});

// ============================================
// checkUnreachableLines Tests
// ============================================

describe('checkUnreachableLines', () => {
  it('should detect unreachable lines', () => {
    const clip = testClips.unreachable();

    const issues = checkUnreachableLines(clip);

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      severity: 'warning',
      lineId: 'orphan',
      message: expect.stringContaining('not reachable')
    });
  });

  it('should return empty array when all lines are reachable', () => {
    const clip = testClips.linear();

    const issues = checkUnreachableLines(clip);

    expect(issues).toHaveLength(0);
  });

  it('should handle branching dialogs correctly', () => {
    const clip = testClips.branching();

    const issues = checkUnreachableLines(clip);

    // All lines in branching dialog should be reachable
    expect(issues).toHaveLength(0);
  });

  it('should return empty array for empty clip', () => {
    const clip = testClips.empty();

    const issues = checkUnreachableLines(clip);

    expect(issues).toHaveLength(0);
  });
});

// ============================================
// checkInfiniteLoops Tests
// ============================================

describe('checkInfiniteLoops', () => {
  it('should detect simple infinite loops', () => {
    const clip = testClips.infiniteLoop();

    const issues = checkInfiniteLoops(clip);

    // Should detect at least one loop warning
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.some(i =>
      i.severity === 'warning' &&
      i.message.includes('infinite loop')
    )).toBe(true);
  });

  it('should NOT flag loops that include choices (user interaction breaks loop)', () => {
    // A loop with a choice is NOT an infinite loop - user can break it
    const line1 = createTestLine({
      id: 'loop-1',
      nextId: null,
      choices: ['Continue'],
      choiceTargetIds: ['loop-1'] // Points back to itself, but has a choice
    });
    const clip = createTestClip({ lines: [line1] });

    const issues = checkInfiniteLoops(clip);

    // No infinite loop - the choice interaction breaks it
    expect(issues.filter(i => i.message.includes('infinite loop'))).toHaveLength(0);
  });

  it('should NOT flag linear dialogs', () => {
    const clip = testClips.linear();

    const issues = checkInfiniteLoops(clip);

    expect(issues).toHaveLength(0);
  });
});

// ============================================
// validateClip (Integration) Tests
// ============================================

describe('validateClip', () => {
  /**
   * Teaching point: validateClip orchestrates all the individual validators.
   * We test it as a higher-level integration to ensure they work together.
   */

  it('should return valid=true for a well-formed clip', () => {
    const clip = testClips.linear();
    const registry = testRegistries.standard();

    const result = validateClip(clip, registry);

    expect(result.valid).toBe(true);
    expect(result.issues.filter(i => i.severity === 'error')).toHaveLength(0);
  });

  it('should return valid=false when there are errors', () => {
    const clip = testClips.danglingRef(); // Has invalid nextId
    const registry = testRegistries.empty();

    const result = validateClip(clip, registry);

    expect(result.valid).toBe(false);
    expect(result.issues.some(i => i.severity === 'error')).toBe(true);
  });

  it('should return valid=true even with warnings (warnings are non-blocking)', () => {
    // A clip with unreachable lines produces warnings, not errors
    const clip = testClips.unreachable();
    const registry = testRegistries.empty();

    const result = validateClip(clip, registry);

    // Valid is true because there are no ERRORS
    expect(result.valid).toBe(true);
    // But there should be warnings
    expect(result.issues.some(i => i.severity === 'warning')).toBe(true);
  });

  it('should aggregate issues from all validation checks', () => {
    // Create a clip with multiple problems
    const line1 = createTestLine({
      id: 'bad-line',
      text: '', // Error: empty text
      nextId: 'nonexistent', // Error: dangling ref
      actors: [{ id: 'unknown', action: 'show', x: 2.0, y: -1.0, transition: 'instant', duration: 0 }]
    });
    const clip = createTestClip({ lines: [line1] });
    const registry = testRegistries.empty();

    const result = validateClip(clip, registry);

    // Should have multiple issues
    expect(result.issues.length).toBeGreaterThan(1);
    expect(result.valid).toBe(false);
  });
});

// ============================================
// Helper Function Tests
// ============================================

describe('helper functions', () => {
  describe('getIssuesForLine', () => {
    it('should filter issues by line ID', () => {
      const clip = createTestClip({
        lines: [
          createTestLine({ id: 'line-a', text: '' }),
          createTestLine({ id: 'line-b', text: '' })
        ]
      });
      const registry = testRegistries.empty();
      const result = validateClip(clip, registry);

      const lineAIssues = getIssuesForLine(result, 'line-a');
      const lineBIssues = getIssuesForLine(result, 'line-b');

      // Each line should have its own issues
      expect(lineAIssues.every(i => i.lineId === 'line-a')).toBe(true);
      expect(lineBIssues.every(i => i.lineId === 'line-b')).toBe(true);
    });
  });

  describe('lineHasErrors', () => {
    it('should return true when line has errors', () => {
      const line = createTestLine({ id: 'bad', text: '' });
      const clip = createTestClip({ lines: [line] });
      const registry = testRegistries.empty();
      const result = validateClip(clip, registry);

      expect(lineHasErrors(result, 'bad')).toBe(true);
    });

    it('should return false when line has only warnings', () => {
      // Unreachable line produces warning, not error
      const clip = testClips.unreachable();
      const registry = testRegistries.empty();
      const result = validateClip(clip, registry);

      expect(lineHasErrors(result, 'orphan')).toBe(false);
    });
  });

  describe('lineHasWarnings', () => {
    it('should return true when line has warnings', () => {
      const clip = testClips.unreachable();
      const registry = testRegistries.empty();
      const result = validateClip(clip, registry);

      expect(lineHasWarnings(result, 'orphan')).toBe(true);
    });
  });
});

// ============================================
// checkActorTextures Tests (NEW)
// ============================================

describe('checkActorTextures', () => {
  /**
   * Teaching point: This new function validates that all actors used in a clip
   * have their textures available in the asset store. It's critical for export.
   */

  describe('actor registration checks', () => {
    it('should return error when actor is not in registry', () => {
      // ARRANGE: Clip uses 'hero' and 'villain', but registry is empty
      const clip = testClips.withActors();
      const registry = testRegistries.empty();
      const assetChecker = testAssetCheckers.noneExist();

      // ACT
      const issues = checkActorTextures(clip, registry, assetChecker);

      // ASSERT: Should have errors for unregistered actors
      expect(issues.length).toBeGreaterThan(0);
      expect(issues.some(i =>
        i.severity === 'error' &&
        i.message.includes('not registered')
      )).toBe(true);
    });

    it('should NOT return error when all actors are registered', () => {
      const clip = testClips.withActors();
      const registry = testRegistries.standard(); // has hero and villain
      const assetChecker = testAssetCheckers.standard(); // textures exist

      const issues = checkActorTextures(clip, registry, assetChecker);

      // No registration errors
      expect(issues.filter(i => i.message.includes('not registered'))).toHaveLength(0);
    });
  });

  describe('texture assignment checks', () => {
    it('should return error when actor has no texture assigned', () => {
      // ARRANGE: Registry has actor with empty texture
      const clip = createTestClip({
        lines: [
          createTestLine({
            actors: [{ id: 'ghost', action: 'show', x: 0.5, y: 0.5, transition: 'instant', duration: 0.3 }]
          })
        ]
      });
      const registry = testRegistries.withMissingTexture(); // ghost has empty texture
      const assetChecker = testAssetCheckers.heroOnly();

      // ACT
      const issues = checkActorTextures(clip, registry, assetChecker);

      // ASSERT
      expect(issues.some(i =>
        i.severity === 'error' &&
        i.message.includes('ghost') &&
        i.message.includes('no texture assigned')
      )).toBe(true);
    });

    it('should return error when actor texture file not found in assets', () => {
      // ARRANGE: Actor has texture assigned, but file doesn't exist
      const clip = testClips.withActors(); // uses hero and villain
      const registry = testRegistries.standard(); // has textures defined
      const assetChecker = testAssetCheckers.heroOnly(); // Only hero.png exists!

      // ACT
      const issues = checkActorTextures(clip, registry, assetChecker);

      // ASSERT: Should complain about villain's missing texture
      expect(issues.some(i =>
        i.severity === 'error' &&
        i.message.includes('villain') &&
        i.message.includes('not found in assets')
      )).toBe(true);
    });

    it('should NOT return error when all textures exist', () => {
      const clip = testClips.withActors();
      const registry = testRegistries.standard();
      const assetChecker = testAssetCheckers.standard(); // Both textures exist

      const issues = checkActorTextures(clip, registry, assetChecker);

      // No texture errors
      expect(issues.filter(i => i.message.includes('texture'))).toHaveLength(0);
    });
  });

  describe('deduplication', () => {
    it('should only report each actor once even if used multiple times', () => {
      // ARRANGE: Same actor used in multiple lines
      const clip = createTestClip({
        lines: [
          createTestLine({
            id: 'line-1',
            actors: [{ id: 'hero', action: 'show', x: 0.3, y: 0.1, transition: 'instant', duration: 0.3 }]
          }),
          createTestLine({
            id: 'line-2',
            actors: [
              { id: 'hero', action: 'move', x: 0.5, y: 0.1, transition: 'slide', duration: 0.5 },
              { id: 'hero', action: 'hide', x: 0.5, y: 0.1, transition: 'fade', duration: 0.3 }
            ]
          })
        ]
      });
      const registry = testRegistries.empty(); // No actors!
      const assetChecker = testAssetCheckers.noneExist();

      // ACT
      const issues = checkActorTextures(clip, registry, assetChecker);

      // ASSERT: Only one error for 'hero', not three
      const heroErrors = issues.filter(i => i.message.includes('hero'));
      expect(heroErrors).toHaveLength(1);
    });
  });

  describe('edge cases', () => {
    it('should handle clip with no actors gracefully', () => {
      const clip = testClips.linear(); // No actors
      const registry = testRegistries.standard();
      const assetChecker = testAssetCheckers.standard();

      const issues = checkActorTextures(clip, registry, assetChecker);

      expect(issues).toHaveLength(0);
    });

    it('should handle empty clip gracefully', () => {
      const clip = testClips.empty();
      const registry = testRegistries.empty();
      const assetChecker = testAssetCheckers.noneExist();

      const issues = checkActorTextures(clip, registry, assetChecker);

      expect(issues).toHaveLength(0);
    });
  });
});

// ============================================
// validateClip with assetChecker Tests (UPDATED)
// ============================================

describe('validateClip with assetChecker', () => {
  /**
   * Teaching point: validateClip now optionally accepts an assetChecker
   * to validate texture availability during export.
   */

  it('should return valid=false when actors have missing textures', () => {
    const clip = testClips.withActors();
    const registry = testRegistries.standard();
    const assetChecker = testAssetCheckers.heroOnly(); // villain.png missing!

    const result = validateClip(clip, registry, assetChecker);

    expect(result.valid).toBe(false);
    expect(result.issues.some(i =>
      i.severity === 'error' &&
      i.field === 'actors'
    )).toBe(true);
  });

  it('should return valid=true when all actor textures exist', () => {
    const clip = testClips.withActors();
    const registry = testRegistries.standard();
    const assetChecker = testAssetCheckers.standard();

    const result = validateClip(clip, registry, assetChecker);

    // Should be valid (assuming no other errors)
    expect(result.valid).toBe(true);
  });

  it('should skip texture checks when assetChecker not provided', () => {
    // ARRANGE: Missing textures, but no assetChecker
    const clip = testClips.withActors();
    const registry = testRegistries.withPlaceholders(); // Empty textures!

    // ACT: No assetChecker = backwards compatible
    const result = validateClip(clip, registry);

    // ASSERT: Should not have texture errors (check is skipped)
    expect(result.issues.filter(i =>
      i.message.includes('texture') ||
      i.message.includes('not found in assets')
    )).toHaveLength(0);
  });

  it('should combine texture errors with other validation errors', () => {
    // ARRANGE: Clip with BOTH text error and texture error
    const clip = createTestClip({
      lines: [
        createTestLine({
          text: '', // Error: empty text
          actors: [{ id: 'hero', action: 'show', x: 0.5, y: 0.5, transition: 'instant', duration: 0.3 }]
        })
      ]
    });
    const registry = testRegistries.standard();
    const assetChecker = testAssetCheckers.noneExist(); // No textures!

    // ACT
    const result = validateClip(clip, registry, assetChecker);

    // ASSERT: Should have both types of errors
    expect(result.valid).toBe(false);
    expect(result.issues.some(i => i.field === 'text')).toBe(true);
    expect(result.issues.some(i => i.field === 'actors')).toBe(true);
  });
});
