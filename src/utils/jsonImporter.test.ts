/**
 * JSON Importer - Unit Tests
 *
 * Teaching points demonstrated:
 * 1. Testing the inverse of exporter (index → UUID conversion)
 * 2. Error handling for malformed input
 * 3. Legacy format migration testing
 * 4. Boundary condition testing
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  importClipJson,
  importActorsJson,
  isValidClipFilename,
  isValidActorsFilename,
  createPlaceholderActors
} from './jsonImporter';
import { rawJson, testRegistries } from '@/test/fixtures';

// Reset UUID counter before each test (via setup.ts)

// ============================================
// importClipJson Tests
// ============================================

describe('importClipJson', () => {
  describe('basic parsing', () => {
    it('should parse valid JSON and return clip', () => {
      const result = importClipJson(rawJson.valid);

      expect(result.clip).toBeDefined();
      expect(result.clip.name).toBe('test_dialog');
      expect(result.clip.lines).toHaveLength(2);
    });

    it('should use fallback name when JSON has no name', () => {
      const json = JSON.stringify({
        lines: [{ text: 'Hello' }]
      });

      const result = importClipJson(json, 'fallback_name');

      expect(result.clip.name).toBe('fallback_name');
    });

    it('should default startIndex to 0 when not specified', () => {
      const json = JSON.stringify({
        lines: [{ text: 'Hello' }]
      });

      const result = importClipJson(json);

      expect(result.clip.startIndex).toBe(0);
    });

    it('should preserve textboxTexture when present', () => {
      const json = JSON.stringify({
        name: 'test',
        textboxTexture: 'custom_box.png',
        lines: [{ text: 'Hello' }]
      });

      const result = importClipJson(json);

      expect(result.clip.textboxTexture).toBe('custom_box.png');
    });
  });

  describe('index to UUID conversion', () => {
    /**
     * Teaching point: This is the INVERSE of what exporter does.
     * We convert array indices to UUIDs for internal stability.
     */

    it('should generate UUIDs for all lines', () => {
      const result = importClipJson(rawJson.valid);

      // Each line should have a UUID
      expect(result.clip.lines[0].id).toBe('test-uuid-0');
      expect(result.clip.lines[1].id).toBe('test-uuid-1');
    });

    it('should convert next indices to UUIDs', () => {
      const result = importClipJson(rawJson.valid);

      // Line 0 has next: 1, should become UUID of line 1
      expect(result.clip.lines[0].nextId).toBe('test-uuid-1');
    });

    it('should set nextId to null for next: -1 (end of dialog)', () => {
      const result = importClipJson(rawJson.valid);

      // Line 1 has next: -1
      expect(result.clip.lines[1].nextId).toBeNull();
    });

    it('should convert choiceTargets indices to UUIDs', () => {
      const result = importClipJson(rawJson.withChoices);

      // Start line has choiceTargets: [1, 2]
      expect(result.clip.lines[0].choiceTargetIds).toEqual([
        'test-uuid-1',
        'test-uuid-2'
      ]);
    });

    it('should handle out-of-bounds indices gracefully', () => {
      const json = JSON.stringify({
        lines: [
          { text: 'Hello', next: 999 } // Invalid index
        ]
      });

      // Should not throw
      const result = importClipJson(json);

      // Invalid index should result in null nextId
      expect(result.clip.lines[0].nextId).toBeNull();
    });
  });

  describe('line content parsing', () => {
    it('should parse speaker when present', () => {
      const json = JSON.stringify({
        lines: [{ speaker: 'Hero', text: 'Hello' }]
      });

      const result = importClipJson(json);

      expect(result.clip.lines[0].speaker).toBe('Hero');
    });

    it('should default speaker to empty string when missing', () => {
      const json = JSON.stringify({
        lines: [{ text: 'Hello' }]
      });

      const result = importClipJson(json);

      expect(result.clip.lines[0].speaker).toBe('');
    });

    it('should parse choices array', () => {
      const result = importClipJson(rawJson.withChoices);

      expect(result.clip.lines[0].choices).toEqual(['Yes', 'No']);
    });
  });

  describe('actor command parsing', () => {
    it('should parse actor commands', () => {
      const json = JSON.stringify({
        lines: [{
          text: 'Hello',
          actors: [{
            id: 'hero',
            action: 'show',
            x: 0.3,
            y: 0.1,
            transition: 'fade',
            duration: 0.5
          }]
        }]
      });

      const result = importClipJson(json);

      expect(result.clip.lines[0].actors).toHaveLength(1);
      expect(result.clip.lines[0].actors![0]).toMatchObject({
        id: 'hero',
        action: 'show',
        x: 0.3,
        y: 0.1
      });
    });

    it('should provide default values for missing actor fields', () => {
      const json = JSON.stringify({
        lines: [{
          text: 'Hello',
          actors: [{
            id: 'hero',
            action: 'show'
            // Missing x, y, transition, duration
          }]
        }]
      });

      const result = importClipJson(json);
      const actor = result.clip.lines[0].actors![0];

      // Should have sensible defaults
      expect(actor.x).toBe(0.5);
      expect(actor.y).toBe(0.5);
      expect(actor.transition).toBe('instant');
      expect(actor.duration).toBe(0.3);
    });

    it('should track referenced actor IDs', () => {
      const json = JSON.stringify({
        lines: [
          { text: 'L1', actors: [{ id: 'hero', action: 'show' }] },
          { text: 'L2', actors: [{ id: 'villain', action: 'show' }, { id: 'hero', action: 'move' }] }
        ]
      });

      const result = importClipJson(json);

      // Should have unique actor IDs
      expect(result.referencedActorIds).toContain('hero');
      expect(result.referencedActorIds).toContain('villain');
      expect(result.referencedActorIds).toHaveLength(2); // No duplicates
    });
  });

  describe('background parsing', () => {
    it('should parse new object format backgrounds', () => {
      const json = JSON.stringify({
        lines: [{
          text: 'Hello',
          background: {
            image: 'forest.png',
            transition: 'instant',
            duration: 0.8
          }
        }]
      });

      const result = importClipJson(json);

      expect(result.clip.lines[0].background).toMatchObject({
        image: 'forest.png',
        transition: 'instant',
        duration: 0.8
      });
    });

    it('should convert legacy string format to object', () => {
      /**
       * Teaching point: Supporting legacy formats is CRITICAL for
       * backwards compatibility. Old files should still work.
       */
      const result = importClipJson(rawJson.legacyBackground);

      expect(result.clip.lines[0].background).toMatchObject({
        image: 'forest.png',
        transition: 'fade',     // Default
        duration: 0.5           // Default
      });
    });

    it('should provide defaults for missing transition fields', () => {
      const json = JSON.stringify({
        lines: [{
          text: 'Hello',
          background: { image: 'test.png' }  // No transition/duration
        }]
      });

      const result = importClipJson(json);

      expect(result.clip.lines[0].background!.transition).toBe('fade');
      expect(result.clip.lines[0].background!.duration).toBe(0.5);
    });
  });

  describe('error handling', () => {
    it('should throw on invalid JSON', () => {
      expect(() => importClipJson(rawJson.invalid)).toThrow();
    });

    it('should throw on missing lines array', () => {
      const json = JSON.stringify({ name: 'test' });  // No lines

      expect(() => importClipJson(json)).toThrow();
    });
  });
});

// ============================================
// importActorsJson Tests
// ============================================

describe('importActorsJson', () => {
  it('should parse valid actors.json', () => {
    const registry = importActorsJson(rawJson.actors);

    expect(registry.actors).toBeDefined();
    expect(registry.actors.hero).toMatchObject({
      texture: 'hero.png',
      scale: 1.0
    });
  });

  it('should throw on invalid structure (missing actors key)', () => {
    expect(() => importActorsJson(rawJson.invalidActors)).toThrow(
      'Invalid actors.json'
    );
  });

  it('should throw on invalid JSON', () => {
    expect(() => importActorsJson('not json')).toThrow();
  });

  it('should handle empty actors object', () => {
    const json = JSON.stringify({ actors: {} });

    const registry = importActorsJson(json);

    expect(registry.actors).toEqual({});
  });
});

// ============================================
// Filename Validation Tests
// ============================================

describe('filename validation', () => {
  describe('isValidClipFilename', () => {
    it('should return true for exact "clip.json"', () => {
      expect(isValidClipFilename('clip.json')).toBe(true);
    });

    it('should return false for case variations', () => {
      expect(isValidClipFilename('Clip.json')).toBe(false);
      expect(isValidClipFilename('CLIP.JSON')).toBe(false);
      expect(isValidClipFilename('clip.JSON')).toBe(false);
    });

    it('should return false for different names', () => {
      expect(isValidClipFilename('dialog.json')).toBe(false);
      expect(isValidClipFilename('clips.json')).toBe(false);
    });
  });

  describe('isValidActorsFilename', () => {
    it('should return true for exact "actors.json"', () => {
      expect(isValidActorsFilename('actors.json')).toBe(true);
    });

    it('should return false for case variations', () => {
      expect(isValidActorsFilename('Actors.json')).toBe(false);
      expect(isValidActorsFilename('ACTORS.JSON')).toBe(false);
    });

    it('should return false for different names', () => {
      expect(isValidActorsFilename('actor.json')).toBe(false);
    });
  });
});

// ============================================
// createPlaceholderActors Tests
// ============================================

describe('createPlaceholderActors', () => {
  it('should create placeholders for unknown actors', () => {
    const actorIds = ['hero', 'villain', 'sidekick'];

    const registry = createPlaceholderActors(actorIds);

    expect(Object.keys(registry.actors)).toHaveLength(3);
    expect(registry.actors.hero).toMatchObject({
      texture: '',  // Empty = no sprite
      scale: 1.0
    });
  });

  it('should preserve existing actors from registry', () => {
    const existingRegistry = testRegistries.standard(); // has hero, villain
    const actorIds = ['hero', 'newguy'];

    const registry = createPlaceholderActors(actorIds, existingRegistry);

    // Should keep existing hero with its texture
    expect(registry.actors.hero.texture).toBe('hero.png');
    // Should add placeholder for newguy
    expect(registry.actors.newguy.texture).toBe('');
  });

  it('should not duplicate actors', () => {
    const actorIds = ['hero', 'hero', 'hero']; // Duplicates

    const registry = createPlaceholderActors(actorIds);

    expect(Object.keys(registry.actors)).toHaveLength(1);
  });

  it('should handle empty actor list', () => {
    const registry = createPlaceholderActors([]);

    expect(registry.actors).toEqual({});
  });
});
