<script setup lang="ts">
/**
 * AppLayout Component
 *
 * Main application layout with resizable panels:
 * - Left: Asset Pane
 * - Center: Dialog Tree (Vue Flow)
 * - Right: Properties Panel
 * - Bottom: Preview Panel
 */

import { ref, computed, onMounted, onUnmounted } from 'vue';
import AppHeader from './AppHeader.vue';
import DialogTree from '@/components/tree/DialogTree.vue';
import PropertiesPanel from '@/components/properties/PropertiesPanel.vue';
import PreviewPanel from '@/components/preview/PreviewPanel.vue';
import AssetPane from '@/components/assets/AssetPane.vue';
import SceneActorsList from '@/components/properties/SceneActorsList.vue';
import AddActorGroupModal from '@/components/properties/AddActorGroupModal.vue';
import { useEditorStore } from '@/stores/editorStore';
import { useDialogStore } from '@/stores/dialogStore';

const editorStore = useEditorStore();
const dialogStore = useDialogStore();

// Panel sizes bound to store
const leftWidth = computed(() => editorStore.uiState.leftPanelWidth);
const leftSplitRatio = computed(() => editorStore.uiState.leftPanelSplitRatio);
const rightWidth = computed(() => editorStore.uiState.rightPanelWidth);
const previewHeight = computed(() => editorStore.uiState.previewHeight);

// Scene actors section state
const isActorSectionExpanded = ref(true);
const showAddModal = ref(false);
const addTextureToGroup = ref<string | undefined>(undefined);
const groupCount = computed(() => Object.keys(dialogStore.actorGroupRegistry.groups).length);

function toggleActorSection() {
  isActorSectionExpanded.value = !isActorSectionExpanded.value;
}

function openAddModal() {
  addTextureToGroup.value = undefined;
  showAddModal.value = true;
}

function handleAddTexture(groupName: string) {
  addTextureToGroup.value = groupName;
  showAddModal.value = true;
}

function closeModal() {
  showAddModal.value = false;
  addTextureToGroup.value = undefined;
}

// Resize state
type ResizeType = 'left' | 'right' | 'preview' | 'left-split' | null;
const resizing = ref<ResizeType>(null);
const startX = ref(0);
const startY = ref(0);
const startSize = ref(0);
const leftPanelRef = ref<HTMLElement | null>(null);

// Min/max constraints
const MIN_PANEL_WIDTH = 120;
const MAX_PANEL_WIDTH = 400;
const MIN_PREVIEW_HEIGHT = 150;
const MAX_PREVIEW_HEIGHT = 600;
const MIN_SPLIT_RATIO = 0.2;
const MAX_SPLIT_RATIO = 0.8;

function startResize(type: ResizeType, event: MouseEvent) {
  resizing.value = type;
  startX.value = event.clientX;
  startY.value = event.clientY;

  if (type === 'left') {
    startSize.value = leftWidth.value;
  } else if (type === 'right') {
    startSize.value = rightWidth.value;
  } else if (type === 'preview') {
    startSize.value = previewHeight.value;
  } else if (type === 'left-split') {
    startSize.value = leftSplitRatio.value;
  }

  const isVertical = type === 'preview' || type === 'left-split';
  document.body.style.cursor = isVertical ? 'row-resize' : 'col-resize';
  document.body.style.userSelect = 'none';
}

function onMouseMove(event: MouseEvent) {
  if (!resizing.value) return;

  if (resizing.value === 'left') {
    const delta = event.clientX - startX.value;
    const newWidth = Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, startSize.value + delta));
    editorStore.updateUIState({ leftPanelWidth: newWidth });
  } else if (resizing.value === 'right') {
    const delta = startX.value - event.clientX;
    const newWidth = Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, startSize.value + delta));
    editorStore.updateUIState({ rightPanelWidth: newWidth });
  } else if (resizing.value === 'preview') {
    const delta = startY.value - event.clientY;
    const newHeight = Math.max(MIN_PREVIEW_HEIGHT, Math.min(MAX_PREVIEW_HEIGHT, startSize.value + delta));
    editorStore.updateUIState({ previewHeight: newHeight });
  } else if (resizing.value === 'left-split') {
    const panelHeight = leftPanelRef.value?.clientHeight || 400;
    const delta = event.clientY - startY.value;
    const ratioDelta = delta / panelHeight;
    const newRatio = Math.max(MIN_SPLIT_RATIO, Math.min(MAX_SPLIT_RATIO, startSize.value + ratioDelta));
    editorStore.updateUIState({ leftPanelSplitRatio: newRatio });
  }
}

function onMouseUp() {
  if (resizing.value) {
    resizing.value = null;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }
}

onMounted(() => {
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
});

onUnmounted(() => {
  window.removeEventListener('mousemove', onMouseMove);
  window.removeEventListener('mouseup', onMouseUp);
});
</script>

<template>
  <div class="app-layout" :class="{ 'is-resizing': resizing }">
    <AppHeader />

    <div class="main-content">
      <!-- Left Panel: Assets + Scene Actors -->
      <aside ref="leftPanelRef" class="panel panel-left" :style="{ width: leftWidth + 'px' }">
        <!-- Top Section: Assets -->
        <div class="left-section" :style="{ flex: leftSplitRatio }">
          <div class="panel-header">Assets</div>
          <div class="panel-content panel-content--no-padding">
            <AssetPane />
          </div>
        </div>

        <!-- Left Panel Split Handle -->
        <div
          class="resize-handle resize-handle--horizontal resize-handle--internal"
          @mousedown="startResize('left-split', $event)"
        ></div>

        <!-- Bottom Section: Scene Actors -->
        <div class="left-section" :style="{ flex: 1 - leftSplitRatio }">
          <div class="section-header" @click="toggleActorSection">
            <span class="section-toggle">{{ isActorSectionExpanded ? '▼' : '▶' }}</span>
            <span class="section-title">Scene Actors</span>
            <span class="section-count">({{ groupCount }})</span>
            <button class="section-add-btn" @click.stop="openAddModal">+ Add</button>
          </div>
          <div v-if="isActorSectionExpanded" class="section-content">
            <SceneActorsList @add-texture="handleAddTexture" />
          </div>
        </div>
      </aside>

      <!-- Add Actor Group Modal -->
      <AddActorGroupModal
        v-if="showAddModal"
        :existing-group-name="addTextureToGroup"
        @close="closeModal"
        @created="closeModal"
      />

      <!-- Left Resize Handle -->
      <div
        class="resize-handle resize-handle--vertical"
        @mousedown="startResize('left', $event)"
      ></div>

      <!-- Center Area -->
      <div class="center-area">
        <!-- Top: Dialog Tree -->
        <main class="panel panel-center">
          <div class="panel-header">Dialog Tree</div>
          <div class="panel-content panel-content--no-padding">
            <DialogTree />
          </div>
        </main>

        <!-- Preview Resize Handle -->
        <div
          class="resize-handle resize-handle--horizontal"
          @mousedown="startResize('preview', $event)"
        ></div>

        <!-- Bottom: Preview -->
        <section class="panel panel-preview" :style="{ height: previewHeight + 'px' }">
          <div class="panel-header">Preview</div>
          <div class="panel-content panel-content--no-padding">
            <PreviewPanel />
          </div>
        </section>
      </div>

      <!-- Right Resize Handle -->
      <div
        class="resize-handle resize-handle--vertical"
        @mousedown="startResize('right', $event)"
      ></div>

      <!-- Right Panel: Properties -->
      <aside class="panel panel-right" :style="{ width: rightWidth + 'px' }">
        <div class="panel-header">Properties</div>
        <div class="panel-content panel-content--no-padding">
          <PropertiesPanel />
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #252526;
  color: #ccc;
}

/* Prevent text selection and pointer events on children while resizing */
.app-layout.is-resizing {
  user-select: none;
}

.app-layout.is-resizing * {
  pointer-events: none;
}

.app-layout.is-resizing .resize-handle {
  pointer-events: auto;
}

.main-content {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.panel {
  display: flex;
  flex-direction: column;
  background: #1e1e1e;
  border: 1px solid #333;
}

.panel-header {
  padding: 8px 12px;
  background: #2d2d2d;
  border-bottom: 1px solid #333;
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #888;
  flex-shrink: 0;
}

.panel-content {
  flex: 1;
  overflow: auto;
  padding: 8px;
}

.panel-content--no-padding {
  padding: 0;
  overflow: hidden;
}

.panel-left {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
}

.left-section {
  display: flex;
  flex-direction: column;
  min-height: 80px;
  overflow: hidden;
}

.left-section .panel-content {
  flex: 1;
  overflow: auto;
}

.section-header {
  display: flex;
  align-items: center;
  padding: 10px 12px;
  background: #252525;
  cursor: pointer;
  gap: 6px;
  user-select: none;
  flex-shrink: 0;
}

.section-header:hover {
  background: #2a2a2a;
}

.section-toggle {
  font-size: 10px;
  color: #888;
  width: 12px;
}

.section-title {
  font-size: 12px;
  font-weight: 600;
  color: #ccc;
  text-transform: uppercase;
}

.section-count {
  font-size: 11px;
  color: #666;
  flex: 1;
}

.section-add-btn {
  padding: 4px 8px;
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 4px;
  font-size: 11px;
  cursor: pointer;
}

.section-add-btn:hover {
  background: #2563eb;
}

.section-content {
  flex: 1;
  padding: 8px 12px;
  background: #1e1e1e;
  overflow-y: auto;
}

.resize-handle--internal {
  margin: 0;
}

.panel-right {
  flex-shrink: 0;
}

.center-area {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.panel-center {
  flex: 1;
  min-height: 0;
}

.panel-preview {
  flex-shrink: 0;
}

/* Resize Handles */
.resize-handle {
  background: transparent;
  transition: background-color 0.15s;
  flex-shrink: 0;
}

.resize-handle:hover {
  background: #3b82f6;
}

.resize-handle--vertical {
  width: 4px;
  cursor: col-resize;
}

.resize-handle--horizontal {
  height: 4px;
  cursor: row-resize;
}

/* Active resize state */
.is-resizing .resize-handle--vertical {
  background: #3b82f6;
}

.is-resizing .resize-handle--horizontal {
  background: #3b82f6;
}

.placeholder-text {
  color: #666;
  font-style: italic;
  text-align: center;
  margin-top: 40px;
}
</style>
