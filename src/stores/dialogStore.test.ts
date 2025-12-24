/**
 * Dialog Store - Integration Tests
 *
 * Teaching points demonstrated:
 * 1. Testing Pinia stores with fresh instances per test
 * 2. Testing state mutations and reactivity
 * 3. Testing computed getters
 * 4. Testing action sequences (multi-step workflows)
 * 5. Test isolation - each test starts with clean state
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useDialogStore } from './dialogStore';
import { testClips, testLines, testRegistries, createTestLine } from '@/test/fixtures';
import type { DialogLine, ActorCommand } from '@/types';

/**
 * Teaching point: For store tests, we need a fresh Pinia instance per test.
 * This ensures tests don't leak state to each other.
 */
describe('dialogStore', () => {
  /**
   * beforeEach runs before EVERY test in this describe block.
   * We create a fresh Pinia to ensure test isolation.
   */
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  // ============================================
  // Initial State Tests
  // ============================================

  describe('initial state', () => {
    it('should start with empty clip named "untitled"', () => {
      const store = useDialogStore();

      expect(store.clip.name).toBe('untitled');
      expect(store.clip.lines).toHaveLength(0);
      expect(store.clip.startIndex).toBe(0);
    });

    it('should start with empty actor registry', () => {
      const store = useDialogStore();

      expect(store.actorRegistry.actors).toEqual({});
    });

    it('should have lineCount of 0 initially', () => {
      const store = useDialogStore();

      expect(store.lineCount).toBe(0);
    });
  });

  // ============================================
  // Line CRUD Tests
  // ============================================

  describe('addLine', () => {
    it('should add a line to the clip', () => {
      const store = useDialogStore();

      const newLine = store.addLine();

      expect(store.clip.lines).toHaveLength(1);
      // Note: We use toStrictEqual because Vue's reactivity system wraps
      // objects in Proxy, making reference equality (toBe) fail
      expect(newLine).toStrictEqual(store.clip.lines[0]);
    });

    it('should generate a unique ID for new lines', () => {
      const store = useDialogStore();

      const line1 = store.addLine();
      const line2 = store.addLine();

      expect(line1.id).not.toBe(line2.id);
    });

    it('should add line after specified line when afterId provided', () => {
      const store = useDialogStore();

      // Add three lines
      const first = store.addLine();
      const third = store.addLine();

      // Insert between them
      const second = store.addLine(first.id);

      // Order should be: first, second, third
      expect(store.clip.lines[0].id).toBe(first.id);
      expect(store.clip.lines[1].id).toBe(second.id);
      expect(store.clip.lines[2].id).toBe(third.id);
    });

    it('should add at end when afterId does not exist', () => {
      const store = useDialogStore();

      store.addLine();
      const newLine = store.addLine('nonexistent-id');

      // Should be added at end (use toStrictEqual for Vue Proxy objects)
      expect(store.clip.lines[store.clip.lines.length - 1]).toStrictEqual(newLine);
    });

    it('should update lineCount getter', () => {
      const store = useDialogStore();

      store.addLine();
      store.addLine();
      store.addLine();

      expect(store.lineCount).toBe(3);
    });
  });

  describe('updateLine', () => {
    it('should update line properties', () => {
      const store = useDialogStore();
      const line = store.addLine();

      store.updateLine(line.id, {
        speaker: 'Hero',
        text: 'Hello world!'
      });

      expect(store.clip.lines[0].speaker).toBe('Hero');
      expect(store.clip.lines[0].text).toBe('Hello world!');
    });

    it('should preserve properties not being updated', () => {
      const store = useDialogStore();
      const line = store.addLine();

      // First update
      store.updateLine(line.id, { speaker: 'Hero' });
      // Second update (only text)
      store.updateLine(line.id, { text: 'New text' });

      // Speaker should still be 'Hero'
      expect(store.clip.lines[0].speaker).toBe('Hero');
      expect(store.clip.lines[0].text).toBe('New text');
    });

    it('should do nothing if line ID does not exist', () => {
      const store = useDialogStore();
      store.addLine();

      // This should not throw or affect existing lines
      store.updateLine('nonexistent', { speaker: 'Nobody' });

      expect(store.clip.lines[0].speaker).not.toBe('Nobody');
    });
  });

  describe('deleteLine', () => {
    it('should remove line from clip', () => {
      const store = useDialogStore();
      const line1 = store.addLine();
      const line2 = store.addLine();

      store.deleteLine(line1.id);

      expect(store.clip.lines).toHaveLength(1);
      expect(store.clip.lines[0].id).toBe(line2.id);
    });

    it('should do nothing if line ID does not exist', () => {
      const store = useDialogStore();
      store.addLine();

      store.deleteLine('nonexistent');

      expect(store.clip.lines).toHaveLength(1);
    });

    it('should update lineCount getter', () => {
      const store = useDialogStore();
      store.addLine();
      store.addLine();
      store.deleteLine(store.clip.lines[0].id);

      expect(store.lineCount).toBe(1);
    });
  });

  // ============================================
  // Getter Tests
  // ============================================

  describe('getters', () => {
    it('getLineById should return correct line', () => {
      const store = useDialogStore();
      const line1 = store.addLine();
      const line2 = store.addLine();
      store.updateLine(line1.id, { speaker: 'First' });
      store.updateLine(line2.id, { speaker: 'Second' });

      const found = store.getLineById(line2.id);

      expect(found?.speaker).toBe('Second');
    });

    it('getLineById should return undefined for nonexistent ID', () => {
      const store = useDialogStore();
      store.addLine();

      const found = store.getLineById('nonexistent');

      expect(found).toBeUndefined();
    });

    it('getLineByIndex should return correct line', () => {
      const store = useDialogStore();
      store.addLine();
      const second = store.addLine();
      store.updateLine(second.id, { speaker: 'Second' });

      const found = store.getLineByIndex(1);

      expect(found?.speaker).toBe('Second');
    });

    it('getLineIndex should return correct index', () => {
      const store = useDialogStore();
      const first = store.addLine();
      const second = store.addLine();

      expect(store.getLineIndex(first.id)).toBe(0);
      expect(store.getLineIndex(second.id)).toBe(1);
    });

    it('getLineIndex should return -1 for nonexistent ID', () => {
      const store = useDialogStore();
      store.addLine();

      expect(store.getLineIndex('nonexistent')).toBe(-1);
    });
  });

  // ============================================
  // Actor Command Tests
  // ============================================

  describe('actor commands', () => {
    describe('addActorCommand', () => {
      it('should add actor command to line', () => {
        const store = useDialogStore();
        const line = store.addLine();

        const cmd: ActorCommand = {
          id: 'hero',
          action: 'show',
          x: 0.5,
          y: 0.5,
          transition: 'fade',
          duration: 0.5
        };
        store.addActorCommand(line.id, cmd);

        expect(store.clip.lines[0].actors).toHaveLength(1);
        expect(store.clip.lines[0].actors![0].id).toBe('hero');
      });

      it('should initialize actors array if not present', () => {
        const store = useDialogStore();
        const line = store.addLine();
        // line.actors starts undefined

        const cmd: ActorCommand = {
          id: 'hero',
          action: 'show',
          x: 0.5,
          y: 0.5,
          transition: 'instant',
          duration: 0.3
        };
        store.addActorCommand(line.id, cmd);

        expect(Array.isArray(store.clip.lines[0].actors)).toBe(true);
      });
    });

    describe('updateActorCommand', () => {
      it('should update actor command properties', () => {
        const store = useDialogStore();
        const line = store.addLine();
        store.addActorCommand(line.id, {
          id: 'hero',
          action: 'show',
          x: 0.5,
          y: 0.5,
          transition: 'instant',
          duration: 0.3
        });

        store.updateActorCommand(line.id, 0, { x: 0.2, y: 0.8 });

        expect(store.clip.lines[0].actors![0].x).toBe(0.2);
        expect(store.clip.lines[0].actors![0].y).toBe(0.8);
      });
    });

    describe('removeActorCommand', () => {
      it('should remove actor command at index', () => {
        const store = useDialogStore();
        const line = store.addLine();
        store.addActorCommand(line.id, { id: 'hero', action: 'show', x: 0, y: 0, transition: 'instant', duration: 0.3 });
        store.addActorCommand(line.id, { id: 'villain', action: 'show', x: 1, y: 1, transition: 'instant', duration: 0.3 });

        store.removeActorCommand(line.id, 0);

        expect(store.clip.lines[0].actors).toHaveLength(1);
        expect(store.clip.lines[0].actors![0].id).toBe('villain');
      });
    });
  });

  // ============================================
  // Choice Tests
  // ============================================

  describe('choices', () => {
    describe('addChoice', () => {
      it('should add choice to line', () => {
        const store = useDialogStore();
        const line = store.addLine();
        const target = store.addLine();

        store.addChoice(line.id, 'Option A', target.id);

        expect(store.clip.lines[0].choices).toContain('Option A');
        expect(store.clip.lines[0].choiceTargetIds).toContain(target.id);
      });

      it('should initialize arrays if not present', () => {
        const store = useDialogStore();
        const line = store.addLine();
        const target = store.addLine();

        store.addChoice(line.id, 'Option', target.id);

        expect(Array.isArray(store.clip.lines[0].choices)).toBe(true);
        expect(Array.isArray(store.clip.lines[0].choiceTargetIds)).toBe(true);
      });
    });

    describe('updateChoice', () => {
      it('should update choice text and target', () => {
        const store = useDialogStore();
        const line = store.addLine();
        const target1 = store.addLine();
        const target2 = store.addLine();

        store.addChoice(line.id, 'Original', target1.id);
        store.updateChoice(line.id, 0, 'Updated', target2.id);

        expect(store.clip.lines[0].choices![0]).toBe('Updated');
        expect(store.clip.lines[0].choiceTargetIds![0]).toBe(target2.id);
      });
    });

    describe('removeChoice', () => {
      it('should remove choice at index', () => {
        const store = useDialogStore();
        const line = store.addLine();
        const target1 = store.addLine();
        const target2 = store.addLine();

        store.addChoice(line.id, 'Option A', target1.id);
        store.addChoice(line.id, 'Option B', target2.id);
        store.removeChoice(line.id, 0);

        expect(store.clip.lines[0].choices).toHaveLength(1);
        expect(store.clip.lines[0].choices![0]).toBe('Option B');
      });
    });
  });

  // ============================================
  // Actor Registry Tests
  // ============================================

  describe('actor groups', () => {
    describe('addActorGroup', () => {
      it('should add actor group with texture', () => {
        const store = useDialogStore();

        store.addActorGroup('hero', 1.5);
        store.addTextureToGroup('hero', 'default', 'hero.png');

        expect(store.actorRegistry.actors.hero).toMatchObject({
          texture: 'hero.png',
          scale: 1.5
        });
      });

      it('should use default scale of 1.0', () => {
        const store = useDialogStore();

        store.addActorGroup('hero');
        store.addTextureToGroup('hero', 'default', 'hero.png');

        expect(store.actorRegistry.actors.hero.scale).toBe(1.0);
      });
    });

    describe('removeActorGroup', () => {
      it('should remove actor group from registry', () => {
        const store = useDialogStore();
        store.addActorGroup('hero');
        store.addTextureToGroup('hero', 'default', 'hero.png');
        store.addActorGroup('villain');
        store.addTextureToGroup('villain', 'default', 'villain.png');

        store.removeActorGroup('hero');

        expect(store.actorRegistry.actors.hero).toBeUndefined();
        expect(store.actorRegistry.actors.villain).toBeDefined();
      });
    });
  });

  // ============================================
  // Load/Reset Tests
  // ============================================

  describe('loadClip', () => {
    it('should replace current clip with loaded one', () => {
      const store = useDialogStore();
      store.addLine();
      store.addLine();

      const newClip = testClips.linear();
      store.loadClip(newClip);

      expect(store.clip.name).toBe('linear_dialog');
      expect(store.clip.lines).toHaveLength(3);
    });

    it('should work with empty clip', () => {
      const store = useDialogStore();
      store.addLine();

      store.loadClip(testClips.empty());

      expect(store.clip.lines).toHaveLength(0);
    });
  });

  describe('loadRegistry', () => {
    it('should replace current registry', () => {
      const store = useDialogStore();
      store.addActorGroup('old');
      store.addTextureToGroup('old', 'default', 'old.png');

      store.loadRegistry(testRegistries.standard());

      expect(store.actorRegistry.actors.old).toBeUndefined();
      expect(store.actorRegistry.actors.hero).toBeDefined();
    });
  });

  describe('reset', () => {
    it('should restore initial state', () => {
      const store = useDialogStore();
      store.loadClip(testClips.linear());
      store.loadRegistry(testRegistries.standard());

      store.reset();

      expect(store.clip.name).toBe('untitled');
      expect(store.clip.lines).toHaveLength(0);
      expect(store.actorRegistry.actors).toEqual({});
    });
  });

  // ============================================
  // Workflow Integration Tests
  // ============================================

  describe('workflow: creating a branching dialog', () => {
    /**
     * Teaching point: Integration tests verify that multiple actions
     * work together correctly in realistic scenarios.
     */
    it('should support creating a complete dialog with choices', () => {
      const store = useDialogStore();

      // Create start line
      const start = store.addLine();
      store.updateLine(start.id, {
        speaker: 'NPC',
        text: 'Hello traveler! Where do you go?'
      });

      // Create branch lines
      const leftBranch = store.addLine();
      store.updateLine(leftBranch.id, {
        speaker: '',
        text: 'You went left into the forest.'
      });

      const rightBranch = store.addLine();
      store.updateLine(rightBranch.id, {
        speaker: '',
        text: 'You went right toward the mountains.'
      });

      // Add choices
      store.addChoice(start.id, 'Go Left', leftBranch.id);
      store.addChoice(start.id, 'Go Right', rightBranch.id);

      // Verify structure
      expect(store.lineCount).toBe(3);
      expect(store.clip.lines[0].choices).toHaveLength(2);
      expect(store.clip.lines[0].choiceTargetIds).toContain(leftBranch.id);
      expect(store.clip.lines[0].choiceTargetIds).toContain(rightBranch.id);
    });
  });
});
