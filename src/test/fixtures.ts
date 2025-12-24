/**
 * Test Fixtures
 *
 * Reusable test data for consistent testing across the codebase.
 *
 * Teaching points:
 * 1. Fixtures provide CONSISTENT test data - no more copy-pasting between tests
 * 2. Factory functions (createX) let you customize fixtures per test
 * 3. Static fixtures (validClip, emptyClip) represent common scenarios
 * 4. When requirements change, update fixtures in ONE place
 *
 * IMPORTANT DESIGN DECISION: All IDs are deterministic strings, not random UUIDs.
 * This makes assertions easier and tests reproducible.
 */

import type { DialogClip, DialogLine, ActorRegistry, ActorCommand, BackgroundCommand } from '@/types';

// ============================================
// Line Fixtures
// ============================================

/**
 * Create a minimal valid dialog line
 *
 * Usage:
 *   const line = createTestLine({ speaker: 'Hero' });
 */
export function createTestLine(overrides: Partial<DialogLine> = {}): DialogLine {
  return {
    id: `line-${Math.random().toString(36).substr(2, 9)}`,
    speaker: 'Narrator',
    text: 'Test dialog text',
    nextId: null,
    ...overrides
  };
}

/**
 * Pre-built line variations for common test scenarios
 */
export const testLines = {
  /** Basic line with just text */
  basic: (): DialogLine => ({
    id: 'line-basic',
    speaker: '',
    text: 'Hello world',
    nextId: null
  }),

  /** Line with speaker */
  withSpeaker: (): DialogLine => ({
    id: 'line-speaker',
    speaker: 'Hero',
    text: 'I am the hero!',
    nextId: null
  }),

  /** Line with empty text (validation should catch this) */
  emptyText: (): DialogLine => ({
    id: 'line-empty',
    speaker: 'Someone',
    text: '',
    nextId: null
  }),

  /** Line with choices */
  withChoices: (targetIds: string[] = ['target-1', 'target-2']): DialogLine => ({
    id: 'line-choices',
    speaker: 'NPC',
    text: 'What will you do?',
    nextId: null,
    choices: ['Fight', 'Flee'],
    choiceTargetIds: targetIds
  }),

  /** Line with mismatched choices (validation error) */
  mismatchedChoices: (): DialogLine => ({
    id: 'line-mismatched',
    speaker: 'NPC',
    text: 'Choose wisely',
    nextId: null,
    choices: ['A', 'B', 'C'],
    choiceTargetIds: ['target-1'] // Only one target for three choices!
  }),

  /** Line with actor commands */
  withActors: (): DialogLine => ({
    id: 'line-actors',
    speaker: 'Hero',
    text: 'Here I am!',
    nextId: null,
    actors: [
      {
        id: 'hero',
        action: 'show',
        x: 0.3,
        y: 0.1,
        transition: 'fade',
        duration: 0.5
      }
    ]
  }),

  /** Line with background */
  withBackground: (): DialogLine => ({
    id: 'line-bg',
    speaker: '',
    text: 'The scene changes...',
    nextId: null,
    background: {
      image: 'forest.png',
      transition: 'fade',
      duration: 0.5
    }
  })
};

// ============================================
// Clip Fixtures
// ============================================

/**
 * Create a minimal valid dialog clip
 */
export function createTestClip(overrides: Partial<DialogClip> = {}): DialogClip {
  return {
    name: 'test_clip',
    startIndex: 0,
    lines: [createTestLine({ id: 'line-0', text: 'First line', nextId: null })],
    ...overrides
  };
}

/**
 * Pre-built clip scenarios
 */
export const testClips = {
  /** Empty clip (no lines) */
  empty: (): DialogClip => ({
    name: 'empty_clip',
    startIndex: 0,
    lines: []
  }),

  /** Single line clip */
  singleLine: (): DialogClip => ({
    name: 'single_line',
    startIndex: 0,
    lines: [testLines.basic()]
  }),

  /** Linear 3-line conversation */
  linear: (): DialogClip => {
    const line1: DialogLine = { id: 'line-1', speaker: 'A', text: 'Hello', nextId: 'line-2' };
    const line2: DialogLine = { id: 'line-2', speaker: 'B', text: 'Hi there', nextId: 'line-3' };
    const line3: DialogLine = { id: 'line-3', speaker: 'A', text: 'Goodbye', nextId: null };
    return {
      name: 'linear_dialog',
      startIndex: 0,
      lines: [line1, line2, line3]
    };
  },

  /** Branching dialog with choices */
  branching: (): DialogClip => {
    const start: DialogLine = {
      id: 'start',
      speaker: 'NPC',
      text: 'Choose your path',
      nextId: null,
      choices: ['Go left', 'Go right'],
      choiceTargetIds: ['left', 'right']
    };
    const left: DialogLine = { id: 'left', speaker: '', text: 'You went left', nextId: 'end' };
    const right: DialogLine = { id: 'right', speaker: '', text: 'You went right', nextId: 'end' };
    const end: DialogLine = { id: 'end', speaker: '', text: 'The end', nextId: null };
    return {
      name: 'branching_dialog',
      startIndex: 0,
      lines: [start, left, right, end]
    };
  },

  /** Clip with dangling reference (validation error) */
  danglingRef: (): DialogClip => ({
    name: 'dangling_ref',
    startIndex: 0,
    lines: [
      {
        id: 'line-1',
        speaker: '',
        text: 'This points to nothing',
        nextId: 'nonexistent-line' // Doesn't exist!
      }
    ]
  }),

  /** Clip with infinite loop (validation warning) */
  infiniteLoop: (): DialogClip => {
    const line1: DialogLine = { id: 'loop-1', speaker: '', text: 'Loop 1', nextId: 'loop-2' };
    const line2: DialogLine = { id: 'loop-2', speaker: '', text: 'Loop 2', nextId: 'loop-1' };
    return {
      name: 'infinite_loop',
      startIndex: 0,
      lines: [line1, line2]
    };
  },

  /** Clip with unreachable lines */
  unreachable: (): DialogClip => ({
    name: 'unreachable',
    startIndex: 0,
    lines: [
      { id: 'start', speaker: '', text: 'Start', nextId: null },
      { id: 'orphan', speaker: '', text: 'I am unreachable!', nextId: null }
    ]
  }),

  /** Clip with actors (for texture validation testing) */
  withActors: (): DialogClip => ({
    name: 'with_actors',
    startIndex: 0,
    lines: [
      {
        id: 'line-1',
        speaker: 'Hero',
        text: 'I appear!',
        nextId: 'line-2',
        actors: [
          { id: 'hero', action: 'show', x: 0.3, y: 0.1, transition: 'fade', duration: 0.5 }
        ]
      },
      {
        id: 'line-2',
        speaker: 'Villain',
        text: 'And so do I!',
        nextId: null,
        actors: [
          { id: 'villain', action: 'show', x: 0.7, y: 0.1, transition: 'fade', duration: 0.5 }
        ]
      }
    ]
  }),

  /** Clip with multiple actors including one not in registry */
  withMixedActors: (): DialogClip => ({
    name: 'mixed_actors',
    startIndex: 0,
    lines: [
      {
        id: 'line-1',
        speaker: '',
        text: 'Scene with multiple actors',
        nextId: null,
        actors: [
          { id: 'hero', action: 'show', x: 0.3, y: 0.1, transition: 'instant', duration: 0.3 },
          { id: 'ghost', action: 'show', x: 0.5, y: 0.1, transition: 'fade', duration: 0.5 },
          { id: 'unknown', action: 'show', x: 0.7, y: 0.1, transition: 'instant', duration: 0.3 }
        ]
      }
    ]
  })
};

// ============================================
// Actor Registry Fixtures
// ============================================

/**
 * Create a test actor registry
 */
export function createTestRegistry(actors: Record<string, { texture: string; scale: number }> = {}): ActorRegistry {
  return {
    actors: {
      hero: { texture: 'hero.png', scale: 1.0 },
      villain: { texture: 'villain.png', scale: 1.2 },
      ...actors
    }
  };
}

/**
 * Pre-built registry scenarios
 */
export const testRegistries = {
  /** Empty registry */
  empty: (): ActorRegistry => ({ actors: {} }),

  /** Standard two-actor registry */
  standard: (): ActorRegistry => createTestRegistry(),

  /** Registry with an actor missing texture (empty string) */
  withMissingTexture: (): ActorRegistry => ({
    actors: {
      hero: { texture: 'hero.png', scale: 1.0 },
      ghost: { texture: '', scale: 1.0 }  // No texture!
    }
  }),

  /** Registry with placeholder actors (from import without actors.json) */
  withPlaceholders: (): ActorRegistry => ({
    actors: {
      hero: { texture: '', scale: 1.0 },
      villain: { texture: '', scale: 1.0 }
    }
  }),

  /** Large registry for stress testing */
  large: (): ActorRegistry => ({
    actors: Object.fromEntries(
      Array.from({ length: 100 }, (_, i) => [
        `actor_${i}`,
        { texture: `actor_${i}.png`, scale: 1.0 }
      ])
    )
  })
};

// ============================================
// Asset Checker Fixtures (for validation testing)
// ============================================

/**
 * Create a mock asset checker function
 * @param availableAssets - Set of filenames that "exist" in the mock asset store
 */
export function createMockAssetChecker(availableAssets: Set<string>): (filename: string) => boolean {
  return (filename: string) => availableAssets.has(filename);
}

/**
 * Pre-built asset checker scenarios
 */
export const testAssetCheckers = {
  /** All assets exist */
  allExist: (filenames: string[]) => createMockAssetChecker(new Set(filenames)),

  /** No assets exist */
  noneExist: () => createMockAssetChecker(new Set()),

  /** Standard hero/villain textures exist */
  standard: () => createMockAssetChecker(new Set(['hero.png', 'villain.png'])),

  /** Only hero texture exists */
  heroOnly: () => createMockAssetChecker(new Set(['hero.png']))
};

// ============================================
// JSON Fixtures (for import/export testing)
// ============================================

/**
 * Raw JSON that would come from a game clip.json file
 */
export const rawJson = {
  /** Valid game format with indices */
  valid: JSON.stringify({
    name: 'test_dialog',
    startIndex: 0,
    lines: [
      { speaker: 'A', text: 'Hello', next: 1 },
      { speaker: 'B', text: 'Hi', next: -1 }
    ]
  }),

  /** With choices (game format uses indices) */
  withChoices: JSON.stringify({
    name: 'choice_dialog',
    startIndex: 0,
    lines: [
      { text: 'Choose', choices: ['Yes', 'No'], choiceTargets: [1, 2] },
      { text: 'You chose yes', next: -1 },
      { text: 'You chose no', next: -1 }
    ]
  }),

  /** Legacy format with string background (should convert to object) */
  legacyBackground: JSON.stringify({
    name: 'legacy_bg',
    startIndex: 0,
    lines: [
      { text: 'Hello', background: 'forest.png' }
    ]
  }),

  /** Invalid JSON */
  invalid: '{ not valid json',

  /** Valid actors.json */
  actors: JSON.stringify({
    actors: {
      hero: { texture: 'hero.png', scale: 1.0 }
    }
  }),

  /** Invalid actors.json (missing actors key) */
  invalidActors: JSON.stringify({ foo: 'bar' })
};
