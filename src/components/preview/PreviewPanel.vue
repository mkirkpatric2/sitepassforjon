<script setup lang="ts">
/**
 * PreviewPanel Component
 *
 * Container for preview canvas and playback controls.
 * Supports popping out to a separate window and fullscreen mode.
 */
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useDialogStore } from '@/stores/dialogStore';
import { useEditorStore } from '@/stores/editorStore';
import PreviewCanvas from './PreviewCanvas.vue';
import PreviewControls from './PreviewControls.vue';
import PropertiesPanel from '@/components/properties/PropertiesPanel.vue';
import AssetPane from '@/components/assets/AssetPane.vue';

const dialogStore = useDialogStore();
const editorStore = useEditorStore();

const isFullscreen = computed(() => editorStore.isFullscreen);
const propertiesSide = computed(() => editorStore.fullscreenPropertiesSide);
const isEditMode = computed(() => editorStore.isEditMode);
const isAssetsCollapsed = computed(() => editorStore.isFullscreenAssetsCollapsed);

const currentIndex = computed(() => editorStore.previewState.currentLineIndex);

// Sync selection to preview line when in fullscreen
watch(
  [isFullscreen, currentIndex],
  ([fullscreen, index]) => {
    if (fullscreen && index >= 0) {
      const line = dialogStore.clip.lines[index];
      if (line) {
        editorStore.selectLine(line.id);
      }
    }
  },
  { immediate: true }
);
const lineCount = computed(() => dialogStore.lineCount);

const canGoBack = computed(() => currentIndex.value > 0);
const canGoForward = computed(() => currentIndex.value < lineCount.value - 1);

// Popout state
const isPoppedOut = ref(false);
const popoutWindow = ref<Window | null>(null);

function goToStart() {
  editorStore.setPreviewLine(0);
}

function stepBack() {
  if (canGoBack.value) {
    editorStore.stepBackward();
  }
}

function stepForward() {
  if (canGoForward.value) {
    editorStore.stepForward();
  }
}

function goToEnd() {
  if (lineCount.value > 0) {
    editorStore.setPreviewLine(lineCount.value - 1);
  }
}

function handleSpeedChange(e: Event) {
  const value = parseFloat((e.target as HTMLSelectElement).value) as 0.5 | 1 | 2;
  editorStore.setPlaybackSpeed(value);
}

/** Jump to selected line in tree */
function syncToSelection() {
  const selectedId = editorStore.selection.lineId;
  if (selectedId) {
    const index = dialogStore.getLineIndex(selectedId);
    if (index >= 0) {
      editorStore.setPreviewLine(index);
    }
  }
}

/** Open preview in a separate window */
function popOut() {
  if (isPoppedOut.value || popoutWindow.value) return;

  // Open new window with popout route
  const width = 500;
  const height = 600;
  const left = window.screenX + window.outerWidth - width - 50;
  const top = window.screenY + 50;

  const newWindow = window.open(
    `${window.location.origin}${window.location.pathname}?popout=preview`,
    'preview-popout',
    `width=${width},height=${height},left=${left},top=${top},resizable=yes`
  );

  if (newWindow) {
    popoutWindow.value = newWindow;
    isPoppedOut.value = true;

    // Listen for window close
    const checkClosed = setInterval(() => {
      if (newWindow.closed) {
        clearInterval(checkClosed);
        isPoppedOut.value = false;
        popoutWindow.value = null;
      }
    }, 500);
  }
}

/** Bring the popped out window back */
function popIn() {
  if (popoutWindow.value && !popoutWindow.value.closed) {
    popoutWindow.value.close();
  }
  isPoppedOut.value = false;
  popoutWindow.value = null;
}

/** Toggle fullscreen mode */
function toggleFullscreen() {
  editorStore.toggleFullscreen();
}

/** Handle keydown for ESC to exit fullscreen */
function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isFullscreen.value) {
    editorStore.exitFullscreen();
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

// Clean up on unmount
onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (popoutWindow.value && !popoutWindow.value.closed) {
    popoutWindow.value.close();
  }
});
</script>

<template>
  <div class="preview-panel">
    <!-- Controls bar -->
    <PreviewControls v-if="!isPoppedOut" />

    <!-- Normal view: show canvas (hide when fullscreen or popped out) -->
    <div v-if="!isPoppedOut && !isFullscreen" class="preview-panel__canvas">
      <PreviewCanvas />
    </div>

    <!-- Popped out: show placeholder -->
    <div v-else class="preview-panel__placeholder">
      <div class="placeholder-content">
        <span class="placeholder-icon">🪟</span>
        <span class="placeholder-text">Preview in separate window</span>
        <button class="control-btn control-btn--text" @click="popIn">
          Pop In
        </button>
      </div>
    </div>

    <div class="preview-panel__controls">
      <div class="controls-left">
        <button
          class="control-btn control-btn--play"
          :class="{ 'control-btn--active': editorStore.isPlaying }"
          :title="editorStore.isPlaying ? 'Pause (Space)' : 'Play (Space)'"
          @click="editorStore.togglePlayback()"
        >
          {{ editorStore.isPlaying ? '||' : '▶' }}
        </button>
        <select
          class="speed-select"
          :value="editorStore.playbackSpeed"
          @change="handleSpeedChange"
        >
          <option :value="0.5">0.5x</option>
          <option :value="1">1x</option>
          <option :value="2">2x</option>
        </select>
        <button
          class="control-btn"
          :disabled="!canGoBack"
          title="Go to start"
          @click="goToStart"
        >
          ⏮
        </button>
        <button
          class="control-btn"
          :disabled="!canGoBack"
          title="Previous line"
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
          title="Next line"
          @click="stepForward"
        >
          ▶
        </button>
        <button
          class="control-btn"
          :disabled="!canGoForward"
          title="Go to end"
          @click="goToEnd"
        >
          ⏭
        </button>
      </div>

      <div class="controls-right">
        <button
          class="control-btn control-btn--text"
          title="Jump to selected node"
          @click="syncToSelection"
        >
          Sync
        </button>
        <button
          v-if="!isPoppedOut"
          class="control-btn control-btn--icon"
          title="Fullscreen preview"
          @click="toggleFullscreen"
        >
          ⛶
        </button>
        <button
          v-if="!isPoppedOut"
          class="control-btn control-btn--icon"
          title="Pop out preview"
          @click="popOut"
        >
          ↗
        </button>
        <button
          v-else
          class="control-btn control-btn--icon"
          title="Pop in preview"
          @click="popIn"
        >
          ↙
        </button>
      </div>
    </div>

    <!-- Fullscreen overlay -->
    <Teleport to="body">
      <div v-if="isFullscreen" class="fullscreen-overlay" @click.self="toggleFullscreen">
        <div
          class="fullscreen-layout"
          :class="{ 'fullscreen-layout--properties-left': propertiesSide === 'left' }"
        >
          <!-- Assets Panel (Collapsible) -->
          <aside
            class="fullscreen-assets"
            :class="{ 'fullscreen-assets--collapsed': isAssetsCollapsed }"
          >
            <!-- Collapsed: icon button -->
            <button
              v-if="isAssetsCollapsed"
              class="fullscreen-assets__expand-btn"
              title="Show Assets"
              @click="editorStore.toggleFullscreenAssetsCollapsed()"
            >
              <span>📁</span>
            </button>
            <!-- Expanded: full panel -->
            <template v-else>
              <div class="fullscreen-assets__header">
                <span>Assets</span>
                <button
                  class="collapse-btn"
                  title="Hide"
                  @click="editorStore.toggleFullscreenAssetsCollapsed()"
                >◀</button>
              </div>
              <div class="fullscreen-assets__content">
                <AssetPane />
              </div>
            </template>
          </aside>

          <div class="fullscreen-preview-area">
            <PreviewCanvas :is-fullscreen="true" />
            <div class="fullscreen-controls">
              <div class="controls-left">
                <button
                  class="control-btn control-btn--play"
                  :class="{ 'control-btn--active': editorStore.isPlaying }"
                  :title="editorStore.isPlaying ? 'Pause (Space)' : 'Play (Space)'"
                  @click="editorStore.togglePlayback()"
                >
                  {{ editorStore.isPlaying ? '||' : '▶' }}
                </button>
                <select
                  class="speed-select"
                  :value="editorStore.playbackSpeed"
                  @change="handleSpeedChange"
                >
                  <option :value="0.5">0.5x</option>
                  <option :value="1">1x</option>
                  <option :value="2">2x</option>
                </select>
                <button
                  class="control-btn"
                  :disabled="!canGoBack"
                  title="Go to start"
                  @click="goToStart"
                >
                  ⏮
                </button>
                <button
                  class="control-btn"
                  :disabled="!canGoBack"
                  title="Previous line"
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
                  title="Next line"
                  @click="stepForward"
                >
                  ▶
                </button>
                <button
                  class="control-btn"
                  :disabled="!canGoForward"
                  title="Go to end"
                  @click="goToEnd"
                >
                  ⏭
                </button>
              </div>
              <div class="controls-right">
                <span class="fullscreen-hint">ESC to exit</span>
                <button
                  class="control-btn control-btn--icon"
                  title="Exit fullscreen"
                  @click="toggleFullscreen"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
          <aside class="fullscreen-properties">
            <div class="fullscreen-properties__header">
              <span>Properties</span>
              <div class="fullscreen-properties__controls">
                <button
                  class="edit-mode-btn"
                  :class="{ 'edit-mode-btn--active': isEditMode }"
                  title="Toggle edit mode for drag-drop positioning"
                  @click="editorStore.toggleEditMode()"
                >
                  <span class="edit-icon">✎</span>
                  <span>{{ isEditMode ? 'Exit Edit' : 'Edit Mode' }}</span>
                </button>
                <label class="side-toggle">
                  <input
                    type="checkbox"
                    :checked="propertiesSide === 'left'"
                    @change="editorStore.toggleFullscreenPropertiesSide()"
                  />
                  <span>Left</span>
                </label>
              </div>
            </div>
            <div class="fullscreen-properties__content">
              <PropertiesPanel />
            </div>
          </aside>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.preview-panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
}

.preview-panel__canvas {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.preview-panel__placeholder {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #1a1a1a;
}

.placeholder-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  color: #666;
}

.placeholder-icon {
  font-size: 32px;
}

.placeholder-text {
  font-size: 13px;
  font-style: italic;
}

.preview-panel__controls {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  background: #252525;
  border-top: 1px solid #333;
}

.controls-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.controls-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.control-btn {
  padding: 6px 10px;
  background: #3b3b3b;
  border: 1px solid #555;
  border-radius: 4px;
  color: #ccc;
  font-size: 12px;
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

.control-btn--text {
  font-size: 11px;
  padding: 6px 12px;
}

.control-btn--icon {
  padding: 6px 8px;
  font-size: 14px;
}

.line-indicator {
  font-size: 12px;
  color: #888;
  min-width: 60px;
  text-align: center;
}

.control-btn--play {
  background: #22c55e;
  min-width: 36px;
}

.control-btn--play:hover:not(:disabled) {
  background: #16a34a;
}

.control-btn--play.control-btn--active {
  background: #eab308;
}

.control-btn--play.control-btn--active:hover:not(:disabled) {
  background: #ca8a04;
}

.speed-select {
  padding: 4px 6px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #ccc;
  font-size: 11px;
  cursor: pointer;
}

.speed-select:hover {
  border-color: #555;
}

/* Fullscreen overlay styles */
.fullscreen-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(0, 0, 0, 0.95);
  display: flex;
  align-items: center;
  justify-content: center;
}

.fullscreen-layout {
  display: flex;
  width: 95vw;
  height: 90vh;
  max-width: 1600px;
  gap: 16px;
}

.fullscreen-preview-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.fullscreen-preview-area > :first-child {
  flex: 1;
  min-height: 0;
}

.fullscreen-properties {
  width: 300px;
  background: #1e1e1e;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  order: 1;
}

.fullscreen-layout--properties-left .fullscreen-properties {
  order: -1;
}

.fullscreen-properties__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  background: #252525;
  border-bottom: 1px solid #333;
  font-size: 12px;
  font-weight: 600;
  color: #ccc;
}

.fullscreen-properties__content {
  flex: 1;
  overflow-y: auto;
}

.fullscreen-properties__controls {
  display: flex;
  align-items: center;
  gap: 12px;
}

.edit-mode-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: #3b3b3b;
  border: 1px solid #555;
  border-radius: 4px;
  color: #ccc;
  font-size: 11px;
  font-weight: normal;
  cursor: pointer;
  transition: all 0.15s;
}

.edit-mode-btn:hover {
  background: #4a4a4a;
}

.edit-mode-btn--active {
  background: #4a6fa5;
  border-color: #6a8fc5;
  color: #fff;
}

.edit-mode-btn--active:hover {
  background: #5a7fb5;
}

.edit-icon {
  font-size: 11px;
}

.side-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: normal;
  color: #999;
  cursor: pointer;
}

.side-toggle input {
  margin: 0;
  cursor: pointer;
}

.side-toggle:hover {
  color: #ccc;
}

.fullscreen-controls {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: rgba(30, 30, 30, 0.9);
  border-radius: 0 0 8px 8px;
}

.fullscreen-hint {
  font-size: 11px;
  color: #666;
  margin-right: 12px;
}

/* Fullscreen Assets Panel */
.fullscreen-assets {
  width: 250px;
  background: #1e1e1e;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  order: -1;
  transition: width 0.2s ease;
}

.fullscreen-assets--collapsed {
  width: 44px;
}

.fullscreen-assets__expand-btn {
  width: 100%;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #252525;
  border: none;
  cursor: pointer;
  font-size: 20px;
}

.fullscreen-assets__expand-btn:hover {
  background: #3a3a3a;
}

.fullscreen-assets__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  background: #252525;
  border-bottom: 1px solid #333;
  font-size: 12px;
  font-weight: 600;
  color: #ccc;
}

.fullscreen-assets__content {
  flex: 1;
  overflow-y: auto;
}

.collapse-btn {
  padding: 4px 8px;
  background: #3b3b3b;
  border: 1px solid #555;
  border-radius: 4px;
  color: #ccc;
  font-size: 10px;
  cursor: pointer;
}

.collapse-btn:hover {
  background: #4a4a4a;
}
</style>
