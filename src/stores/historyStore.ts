/**
 * History Store
 * Manages undo/redo functionality with state snapshots.
 */

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { useDialogStore } from './dialogStore';
import { useProjectStore } from './projectStore';

interface HistoryEntry {
  clip: string;
  actorRegistry: string;
  nodePositions: string;
  nodeDimensions: string;
  description: string;
  timestamp: number;
}

const MAX_HISTORY_SIZE = 50;

export const useHistoryStore = defineStore('history', () => {
  const undoStack = ref<HistoryEntry[]>([]);
  const redoStack = ref<HistoryEntry[]>([]);
  const isRestoring = ref(false);

  // Debounce timer for text changes
  let textDebounceTimer: number | null = null;
  let pendingDescription: string | null = null;

  /** Whether undo is available */
  const canUndo = computed(() => undoStack.value.length > 0);

  /** Whether redo is available */
  const canRedo = computed(() => redoStack.value.length > 0);

  /** Capture current state as a history entry */
  function captureState(description: string): HistoryEntry {
    const dialogStore = useDialogStore();
    const projectStore = useProjectStore();

    return {
      clip: JSON.stringify(dialogStore.clip),
      actorRegistry: JSON.stringify(dialogStore.actorRegistry),
      nodePositions: JSON.stringify(
        projectStore.project?.editorState?.nodePositions ?? {}
      ),
      nodeDimensions: JSON.stringify(
        projectStore.project?.editorState?.nodeDimensions ?? {}
      ),
      description,
      timestamp: Date.now()
    };
  }

  /**
   * Record current state before making a change.
   * Call this BEFORE modifying state.
   */
  function record(description: string, debounce: boolean = false): void {
    if (isRestoring.value) return;

    if (debounce) {
      // Debounced recording for rapid text changes
      pendingDescription = description;
      if (textDebounceTimer !== null) {
        clearTimeout(textDebounceTimer);
      }
      textDebounceTimer = window.setTimeout(() => {
        if (pendingDescription) {
          pushToUndoStack(pendingDescription);
          pendingDescription = null;
        }
        textDebounceTimer = null;
      }, 250);
    } else {
      // Immediate recording for structural changes
      // Flush any pending debounced change first
      if (textDebounceTimer !== null) {
        clearTimeout(textDebounceTimer);
        textDebounceTimer = null;
        if (pendingDescription) {
          pushToUndoStack(pendingDescription);
          pendingDescription = null;
        }
      }
      pushToUndoStack(description);
    }
  }

  /** Internal: push state to undo stack */
  function pushToUndoStack(description: string): void {
    const entry = captureState(description);
    undoStack.value.push(entry);

    // Trim to max size
    if (undoStack.value.length > MAX_HISTORY_SIZE) {
      undoStack.value.shift();
    }

    // Clear redo stack on new action
    redoStack.value = [];
  }

  /** Undo the last action */
  function undo(): void {
    if (undoStack.value.length === 0) return;

    // Save current state to redo stack
    redoStack.value.push(captureState('Redo point'));

    // Pop and restore previous state
    const entry = undoStack.value.pop()!;
    restoreState(entry);
  }

  /** Redo the last undone action */
  function redo(): void {
    if (redoStack.value.length === 0) return;

    // Save current state to undo stack
    undoStack.value.push(captureState('Undo point'));

    // Pop and restore redo state
    const entry = redoStack.value.pop()!;
    restoreState(entry);
  }

  /** Restore state from a history entry */
  function restoreState(entry: HistoryEntry): void {
    isRestoring.value = true;

    try {
      const dialogStore = useDialogStore();
      const projectStore = useProjectStore();

      dialogStore.loadClip(JSON.parse(entry.clip));
      dialogStore.loadRegistry(JSON.parse(entry.actorRegistry));

      if (projectStore.project?.editorState) {
        projectStore.project.editorState.nodePositions = JSON.parse(entry.nodePositions);
        projectStore.project.editorState.nodeDimensions = JSON.parse(entry.nodeDimensions);
      }
    } finally {
      isRestoring.value = false;
    }
  }

  /** Clear all history */
  function clear(): void {
    undoStack.value = [];
    redoStack.value = [];
    if (textDebounceTimer !== null) {
      clearTimeout(textDebounceTimer);
      textDebounceTimer = null;
    }
    pendingDescription = null;
  }

  return {
    // State
    undoStack,
    redoStack,
    isRestoring,

    // Getters
    canUndo,
    canRedo,

    // Actions
    record,
    undo,
    redo,
    clear
  };
});
