/**
 * Keyboard Shortcuts Composable
 * Centralized keyboard shortcut handling for the dialog editor.
 */

import { onMounted, onUnmounted } from 'vue';
import { useDialogStore } from '@/stores/dialogStore';
import { useEditorStore } from '@/stores/editorStore';
import { useProjectStore } from '@/stores/projectStore';
import { useHistoryStore } from '@/stores/historyStore';

interface Shortcut {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  action: () => void;
  when?: () => boolean;
  description: string;
}

function isInputFocused(): boolean {
  const active = document.activeElement;
  return active instanceof HTMLInputElement ||
         active instanceof HTMLTextAreaElement ||
         active?.getAttribute('contenteditable') === 'true';
}

export function useKeyboardShortcuts() {
  const dialogStore = useDialogStore();
  const editorStore = useEditorStore();
  const projectStore = useProjectStore();
  const historyStore = useHistoryStore();

  const shortcuts: Shortcut[] = [
    // Save project
    {
      key: 's',
      ctrl: true,
      action: () => projectStore.saveProject(),
      description: 'Save project'
    },

    // Delete selected node
    {
      key: 'Delete',
      action: () => {
        if (editorStore.selection.lineId) {
          dialogStore.deleteLine(editorStore.selection.lineId);
          editorStore.clearSelection();
        }
      },
      when: () => !isInputFocused() && !!editorStore.selection.lineId,
      description: 'Delete selected line'
    },

    // Backspace also deletes (alternative)
    {
      key: 'Backspace',
      action: () => {
        if (editorStore.selection.lineId) {
          dialogStore.deleteLine(editorStore.selection.lineId);
          editorStore.clearSelection();
        }
      },
      when: () => !isInputFocused() && !!editorStore.selection.lineId,
      description: 'Delete selected line'
    },

    // Escape to clear selection or exit fullscreen
    {
      key: 'Escape',
      action: () => {
        if (editorStore.isFullscreen) {
          editorStore.exitFullscreen();
        } else if (editorStore.isEditMode) {
          editorStore.exitEditMode();
        } else {
          editorStore.clearSelection();
        }
      },
      description: 'Clear selection / Exit mode'
    },

    // Toggle edit mode
    {
      key: 'e',
      action: () => editorStore.toggleEditMode(),
      when: () => !isInputFocused(),
      description: 'Toggle position edit mode'
    },

    // Toggle playback
    {
      key: ' ',
      action: () => editorStore.togglePlayback(),
      when: () => !isInputFocused(),
      description: 'Toggle playback'
    },

    // Add new line after selected
    {
      key: 'Enter',
      action: () => {
        const newLine = dialogStore.addLine(editorStore.selection.lineId || undefined);
        editorStore.selectLine(newLine.id);
      },
      when: () => !isInputFocused(),
      description: 'Add new line after selected'
    },

    // Undo
    {
      key: 'z',
      ctrl: true,
      action: () => historyStore.undo(),
      description: 'Undo'
    },

    // Redo (Ctrl+Shift+Z)
    {
      key: 'z',
      ctrl: true,
      shift: true,
      action: () => historyStore.redo(),
      description: 'Redo'
    },

    // Redo alternative (Ctrl+Y)
    {
      key: 'y',
      ctrl: true,
      action: () => historyStore.redo(),
      description: 'Redo'
    }
  ];

  function handleKeydown(e: KeyboardEvent) {
    for (const shortcut of shortcuts) {
      const ctrlMatch = shortcut.ctrl ? (e.ctrlKey || e.metaKey) : !(e.ctrlKey || e.metaKey);
      const shiftMatch = shortcut.shift ? e.shiftKey : !e.shiftKey;
      const keyMatch = e.key.toLowerCase() === shortcut.key.toLowerCase() || e.key === shortcut.key;

      if (ctrlMatch && shiftMatch && keyMatch) {
        if (!shortcut.when || shortcut.when()) {
          e.preventDefault();
          shortcut.action();
          return;
        }
      }
    }
  }

  onMounted(() => window.addEventListener('keydown', handleKeydown));
  onUnmounted(() => window.removeEventListener('keydown', handleKeydown));

  return { shortcuts };
}
