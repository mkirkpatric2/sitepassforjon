<script setup lang="ts">
/**
 * PreviewPopout Component
 *
 * Standalone preview for popout window.
 * Syncs state with main window via BroadcastChannel.
 */
import { computed, onMounted, onUnmounted } from 'vue';
import { useDialogStore } from '@/stores/dialogStore';
import { useEditorStore } from '@/stores/editorStore';
import { useAssetStore } from '@/stores/assetStore';
import PreviewCanvas from './PreviewCanvas.vue';

const dialogStore = useDialogStore();
const editorStore = useEditorStore();
const assetStore = useAssetStore();

const currentIndex = computed(() => editorStore.previewState.currentLineIndex);
const lineCount = computed(() => dialogStore.lineCount);

const canGoBack = computed(() => currentIndex.value > 0);
const canGoForward = computed(() => currentIndex.value < lineCount.value - 1);

// BroadcastChannel for sync with main window
let channel: BroadcastChannel | null = null;

function goToStart() {
  editorStore.setPreviewLine(0);
  broadcastState();
}

function stepBack() {
  if (canGoBack.value) {
    editorStore.stepBackward();
    broadcastState();
  }
}

function stepForward() {
  if (canGoForward.value) {
    editorStore.stepForward();
    broadcastState();
  }
}

function goToEnd() {
  if (lineCount.value > 0) {
    editorStore.setPreviewLine(lineCount.value - 1);
    broadcastState();
  }
}

/** Broadcast current state to main window */
function broadcastState() {
  if (channel) {
    channel.postMessage({
      type: 'preview-state',
      currentLineIndex: currentIndex.value
    });
  }
}

/** Handle messages from main window */
function handleMessage(event: MessageEvent) {
  const { type, data } = event.data;

  if (type === 'full-sync') {
    // Full state sync from main window
    if (data.clip) {
      dialogStore.loadClip(data.clip);
    }
    if (data.actorRegistry) {
      dialogStore.loadRegistry(data.actorRegistry);
    }
    if (data.currentLineIndex !== undefined) {
      editorStore.setPreviewLine(data.currentLineIndex);
    }
    if (data.assets) {
      assetStore.loadAssets(data.assets);
    }
  } else if (type === 'preview-state') {
    // Just preview line change
    if (data.currentLineIndex !== undefined) {
      editorStore.setPreviewLine(data.currentLineIndex);
    }
  } else if (type === 'clip-update') {
    // Dialog content changed
    if (data.clip) {
      dialogStore.loadClip(data.clip);
    }
  }
}

/** Request full sync from main window */
function requestSync() {
  if (channel) {
    channel.postMessage({ type: 'request-sync' });
  }
}

onMounted(() => {
  // Set up BroadcastChannel
  channel = new BroadcastChannel('dialog-editor-preview');
  channel.onmessage = handleMessage;

  // Request initial sync
  requestSync();

  // Set window title
  document.title = 'Preview - Dialog Editor';
});

onUnmounted(() => {
  if (channel) {
    channel.close();
  }
});

// Keyboard navigation
function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    stepBack();
  } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    stepForward();
  } else if (event.key === 'Home') {
    goToStart();
  } else if (event.key === 'End') {
    goToEnd();
  }
}

// Enforce minimum window size
const MIN_WIDTH = 500;
const MIN_HEIGHT = 500;

function enforceMinSize() {
  if (window.innerWidth < MIN_WIDTH || window.innerHeight < MIN_HEIGHT) {
    window.resizeTo(
      Math.max(window.outerWidth, MIN_WIDTH + (window.outerWidth - window.innerWidth)),
      Math.max(window.outerHeight, MIN_HEIGHT + (window.outerHeight - window.innerHeight))
    );
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
  window.addEventListener('resize', enforceMinSize);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('resize', enforceMinSize);
});
</script>

<template>
  <div class="preview-popout">
    <div class="preview-popout__canvas">
      <PreviewCanvas />
    </div>

    <div class="preview-popout__controls">
      <button
        class="control-btn"
        :disabled="!canGoBack"
        title="Go to start (Home)"
        @click="goToStart"
      >
        ⏮
      </button>
      <button
        class="control-btn"
        :disabled="!canGoBack"
        title="Previous line (←)"
        @click="stepBack"
      >
        ◀
      </button>
      <span class="line-indicator">
        {{ lineCount > 0 ? `${currentIndex + 1} / ${lineCount}` : '0 / 0' }}
      </span>
      <button
        class="control-btn"
        :disabled="!canGoForward"
        title="Next line (→)"
        @click="stepForward"
      >
        ▶
      </button>
      <button
        class="control-btn"
        :disabled="!canGoForward"
        title="Go to end (End)"
        @click="goToEnd"
      >
        ⏭
      </button>
    </div>
  </div>
</template>

<style scoped>
.preview-popout {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: #1e1e1e;
}

.preview-popout__canvas {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.preview-popout__controls {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: #252525;
  border-top: 1px solid #333;
}

.control-btn {
  padding: 8px 14px;
  background: #3b3b3b;
  border: 1px solid #555;
  border-radius: 4px;
  color: #ccc;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.15s;
}

.control-btn:hover:not(:disabled) {
  background: #4a4a4a;
}

.control-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.line-indicator {
  font-size: 14px;
  color: #888;
  min-width: 80px;
  text-align: center;
}
</style>
