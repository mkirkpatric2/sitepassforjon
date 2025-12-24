/**
 * Dialog Store
 *
 * Manages the dialog content: lines, actors, clip metadata.
 * This is the primary data store for the editor.
 *
 * Phase 2 implementation will add:
 * - CRUD operations for lines
 * - Actor command management
 * - Choice management
 */

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { DialogClip, DialogLine, ActorRegistry, ActorCommand, ActorGroupRegistry, ActorGroup } from '@/types';
import { createDialogClip, createDialogLine, createActorGroup } from '@/types';
import { useHistoryStore } from './historyStore';

export const useDialogStore = defineStore('dialog', () => {
  // ============================================
  // State
  // ============================================

  /** Current dialog clip */
  const clip = ref<DialogClip>(createDialogClip('untitled'));

  /** Actor group registry - editor's internal format */
  const actorGroupRegistry = ref<ActorGroupRegistry>({ groups: {} });

  /** Computed actor registry (flattened from groups) for export/compatibility */
  const actorRegistry = computed<ActorRegistry>(() => {
    const actors: Record<string, { texture: string; scale: number }> = {};
    for (const [, group] of Object.entries(actorGroupRegistry.value.groups)) {
      for (const [key, tex] of Object.entries(group.textures)) {
        actors[key] = {
          texture: tex.filename,
          scale: tex.scale ?? group.defaultScale
        };
      }
    }
    return { actors };
  });

  /** Available actor IDs for dropdowns (flattened from groups) */
  const availableActorIds = computed<string[]>(() => {
    const ids: string[] = [];
    for (const [, group] of Object.entries(actorGroupRegistry.value.groups)) {
      for (const key of Object.keys(group.textures)) {
        ids.push(key);
      }
    }
    return ids.sort();
  });

  // ============================================
  // Getters
  // ============================================

  /** Total number of lines */
  const lineCount = computed(() => clip.value.lines.length);

  /** Get line by UUID */
  const getLineById = computed(() => (id: string): DialogLine | undefined => {
    return clip.value.lines.find(line => line.id === id);
  });

  /** Get line by array index */
  const getLineByIndex = computed(() => (index: number): DialogLine | undefined => {
    return clip.value.lines[index];
  });

  /** Get array index of line by UUID */
  const getLineIndex = computed(() => (id: string): number => {
    return clip.value.lines.findIndex(line => line.id === id);
  });

  // ============================================
  // Actions - Lines
  // ============================================

  /**
   * Add a new line after the specified line (or at end if no ID given)
   */
  function addLine(afterId?: string): DialogLine {
    const history = useHistoryStore();
    history.record('Add line');

    const newLine = createDialogLine();

    if (afterId) {
      const index = clip.value.lines.findIndex(l => l.id === afterId);
      if (index >= 0) {
        clip.value.lines.splice(index + 1, 0, newLine);
        return newLine;
      }
    }

    clip.value.lines.push(newLine);
    return newLine;
  }

  /**
   * Update a line by UUID
   */
  function updateLine(id: string, updates: Partial<DialogLine>): void {
    const history = useHistoryStore();

    // Debounce for text/speaker changes, immediate for structural changes
    const isTextChange = 'text' in updates || 'speaker' in updates;
    history.record('Update line', isTextChange);

    const index = clip.value.lines.findIndex(l => l.id === id);
    const line = clip.value.lines[index];
    if (index >= 0 && line) {
      // Build new line explicitly to handle Partial<DialogLine> type correctly
      // Required fields: use nullish coalescing to prevent undefined
      // Nullable/optional fields: use 'in' operator to preserve intentional values
      clip.value.lines[index] = {
        id: updates.id ?? line.id,
        speaker: updates.speaker ?? line.speaker,
        text: updates.text ?? line.text,
        nextId: 'nextId' in updates ? (updates.nextId ?? null) : line.nextId,
        choices: 'choices' in updates ? updates.choices : line.choices,
        choiceTargetIds: 'choiceTargetIds' in updates ? updates.choiceTargetIds : line.choiceTargetIds,
        actors: 'actors' in updates ? updates.actors : line.actors,
        background: 'background' in updates ? updates.background : line.background,
      };
    } else {
      console.warn('[Store] updateLine failed: line not found with id:', id);
    }
  }

  /**
   * Delete a line by UUID
   * Also clears any references to this line from other lines
   */
  function deleteLine(id: string): void {
    const history = useHistoryStore();
    history.record('Delete line');

    // Clear references to this line before deleting
    for (const line of clip.value.lines) {
      if (line.nextId === id) {
        line.nextId = null;
      }
      if (line.choiceTargetIds) {
        line.choiceTargetIds = line.choiceTargetIds.map(
          targetId => targetId === id ? null : targetId
        );
      }
    }

    // Now delete the line
    const index = clip.value.lines.findIndex(l => l.id === id);
    if (index >= 0) {
      clip.value.lines.splice(index, 1);
    }
  }

  // ============================================
  // Actions - Actor Commands
  // ============================================

  /**
   * Add an actor command to a line
   */
  function addActorCommand(lineId: string, command: ActorCommand): void {
    const history = useHistoryStore();
    history.record('Add actor');

    const line = clip.value.lines.find(l => l.id === lineId);
    if (line) {
      if (!line.actors) {
        line.actors = [];
      }
      line.actors.push(command);
    }
  }

  /**
   * Update an actor command on a line
   */
  function updateActorCommand(lineId: string, index: number, updates: Partial<ActorCommand>): void {
    const history = useHistoryStore();
    history.record('Update actor');

    const line = clip.value.lines.find(l => l.id === lineId);
    if (line?.actors && line.actors[index]) {
      Object.assign(line.actors[index], updates);
    }
  }

  /**
   * Remove an actor command from a line
   */
  function removeActorCommand(lineId: string, index: number): void {
    const history = useHistoryStore();
    history.record('Remove actor');

    const line = clip.value.lines.find(l => l.id === lineId);
    if (line?.actors) {
      line.actors.splice(index, 1);
    }
  }

  // ============================================
  // Actions - Choices
  // ============================================

  /**
   * Add a choice to a line
   */
  function addChoice(lineId: string, text: string, targetId: string): void {
    const history = useHistoryStore();
    history.record('Add choice');

    const line = clip.value.lines.find(l => l.id === lineId);
    if (line) {
      if (!line.choices) line.choices = [];
      if (!line.choiceTargetIds) line.choiceTargetIds = [];

      line.choices.push(text);
      line.choiceTargetIds.push(targetId);
    }
  }

  /**
   * Update a choice on a line
   */
  function updateChoice(lineId: string, index: number, text: string, targetId: string): void {
    const history = useHistoryStore();
    history.record('Update choice', true); // Debounce choice text updates

    const line = clip.value.lines.find(l => l.id === lineId);
    if (line?.choices && line?.choiceTargetIds) {
      if (index < line.choices.length) {
        line.choices[index] = text;
        line.choiceTargetIds[index] = targetId;
      }
    }
  }

  /**
   * Remove a choice from a line
   */
  function removeChoice(lineId: string, index: number): void {
    const history = useHistoryStore();
    history.record('Remove choice');

    const line = clip.value.lines.find(l => l.id === lineId);
    if (line?.choices && line?.choiceTargetIds) {
      line.choices.splice(index, 1);
      line.choiceTargetIds.splice(index, 1);
    }
  }

  // ============================================
  // Actions - Actor Groups
  // ============================================

  /** Add a new actor group */
  function addActorGroup(name: string, defaultScale: number = 1.0): void {
    const history = useHistoryStore();
    history.record('Add actor group');
    actorGroupRegistry.value.groups[name] = createActorGroup(name, defaultScale);
  }

  /** Remove an actor group */
  function removeActorGroup(name: string): void {
    const history = useHistoryStore();
    history.record('Remove actor group');
    delete actorGroupRegistry.value.groups[name];
  }

  /** Add a texture to an actor group */
  function addTextureToGroup(groupName: string, textureKey: string, filename: string, scale?: number): void {
    const history = useHistoryStore();
    history.record('Add texture to group');
    const group = actorGroupRegistry.value.groups[groupName];
    if (group) {
      group.textures[textureKey] = { filename, scale };
    }
  }

  /** Remove a texture from an actor group */
  function removeTextureFromGroup(groupName: string, textureKey: string): void {
    const history = useHistoryStore();
    history.record('Remove texture from group');
    const group = actorGroupRegistry.value.groups[groupName];
    if (group) {
      delete group.textures[textureKey];
    }
  }

  /** Update an actor group's default scale */
  function updateGroupScale(groupName: string, scale: number): void {
    const history = useHistoryStore();
    history.record('Update group scale');
    const group = actorGroupRegistry.value.groups[groupName];
    if (group) {
      group.defaultScale = scale;
    }
  }

  /** Load actor groups from registry */
  function loadActorGroups(registry: ActorGroupRegistry): void {
    actorGroupRegistry.value = registry;
  }

  // ============================================
  // Actions - Load/Reset
  // ============================================

  /**
   * Load a clip into the store
   */
  function loadClip(newClip: DialogClip): void {
    clip.value = newClip;
  }

  /**
   * Load an actor registry (converts to group format)
   * Each actor becomes its own group with its ID as the texture key
   */
  function loadRegistry(registry: ActorRegistry): void {
    const groups: Record<string, ActorGroup> = {};
    for (const [actorId, def] of Object.entries(registry.actors)) {
      // Create a group for each actor using actorId as both group name and texture key
      groups[actorId] = createActorGroup(actorId, def.scale);
      groups[actorId].textures[actorId] = { filename: def.texture };
    }
    actorGroupRegistry.value = { groups };
  }

  /**
   * Reset to empty state
   */
  function reset(): void {
    clip.value = createDialogClip('untitled');
    actorGroupRegistry.value = { groups: {} };
  }

  /**
   * Set the clip's textbox texture
   */
  function setTextboxTexture(filename: string | undefined): void {
    const history = useHistoryStore();
    history.record('Set textbox texture');
    clip.value.textboxTexture = filename;
  }

  return {
    // State
    clip,
    actorGroupRegistry,
    actorRegistry,
    availableActorIds,

    // Getters
    lineCount,
    getLineById,
    getLineByIndex,
    getLineIndex,

    // Actions - Lines
    addLine,
    updateLine,
    deleteLine,

    // Actions - Actor Commands
    addActorCommand,
    updateActorCommand,
    removeActorCommand,

    // Actions - Choices
    addChoice,
    updateChoice,
    removeChoice,

    // Actions - Actor Groups
    addActorGroup,
    removeActorGroup,
    addTextureToGroup,
    removeTextureFromGroup,
    updateGroupScale,
    loadActorGroups,

    // Actions - Load/Reset
    loadClip,
    loadRegistry,
    reset,

    // Actions - Clip Settings
    setTextboxTexture
  };
});
