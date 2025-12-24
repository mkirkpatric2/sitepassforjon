/**
 * Playback Composable
 * Handles auto-advance through dialog lines during preview.
 */

import { watch, onUnmounted, type Ref } from 'vue';
import { useDialogStore } from '@/stores/dialogStore';
import { useEditorStore } from '@/stores/editorStore';

export function usePlayback(isAnimating: Ref<boolean>) {
  const dialogStore = useDialogStore();
  const editorStore = useEditorStore();
  let delayTimer: number | null = null;

  function clearTimer() {
    if (delayTimer !== null) {
      clearTimeout(delayTimer);
      delayTimer = null;
    }
  }

  function startDelayTimer() {
    const currentLine = dialogStore.getLineByIndex(
      editorStore.previewState.currentLineIndex
    );

    // Pause on choice lines
    if (currentLine?.choices?.length) {
      editorStore.pause();
      return;
    }

    // Stop at end
    if (editorStore.previewState.currentLineIndex >= dialogStore.lineCount - 1) {
      editorStore.pause();
      return;
    }

    // Calculate delay with speed multiplier
    const delay = (editorStore.lineDelay / editorStore.playbackSpeed) * 1000;

    delayTimer = window.setTimeout(() => {
      delayTimer = null;
      if (editorStore.isPlaying) {
        editorStore.previewState.currentLineIndex++;
      }
    }, delay);
  }

  watch(
    () => ({
      playing: editorStore.isPlaying,
      animating: isAnimating.value,
      lineIndex: editorStore.previewState.currentLineIndex
    }),
    ({ playing, animating }) => {
      clearTimer();

      if (!playing) return;

      // When animation finishes, start delay timer
      if (!animating) {
        startDelayTimer();
      }
    },
    { immediate: true }
  );

  onUnmounted(() => clearTimer());

  return { clearTimer };
}
