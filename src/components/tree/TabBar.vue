<script setup lang="ts">
/**
 * TabBar Component
 *
 * Horizontal tab bar for organizing dialog nodes into visual groups.
 * Supports: tab switching, creation, renaming, deletion, reordering, and node drop.
 */
import { ref, computed } from 'vue';
import { TAB_SHOW_ALL, TAB_BOXED_ALL, TAB_HYBRID, TAB_DEFAULT } from '@/types';
import { useEditorStore } from '@/stores/editorStore';

const editorStore = useEditorStore();

// Context menu state
const contextMenu = ref<{ visible: boolean; x: number; y: number; tabId: string | null }>({
  visible: false,
  x: 0,
  y: 0,
  tabId: null
});

// Rename state
const renaming = ref<{ tabId: string; name: string } | null>(null);
const renameInput = ref<HTMLInputElement | null>(null);

// Drag state for tab reordering
const draggingTabId = ref<string | null>(null);
const dragOverTabId = ref<string | null>(null);

// Node counts per tab
const tabNodeCounts = computed(() => editorStore.getTabNodeCounts());

function handleTabClick(tabId: string) {
  editorStore.setActiveTab(tabId);
  closeContextMenu();
}

function handleShowAllClick() {
  editorStore.setActiveTab(TAB_SHOW_ALL);
  closeContextMenu();
}

function handleBoxedAllClick() {
  editorStore.setActiveTab(TAB_BOXED_ALL);
  closeContextMenu();
}

function handleHybridClick() {
  editorStore.setActiveTab(TAB_HYBRID);
  closeContextMenu();
}

function handleAddTab() {
  const name = `Tab ${editorStore.sortedTabs.length + 1}`;
  const newTabId = editorStore.createTab(name);
  editorStore.setActiveTab(newTabId);
}

function handleContextMenu(event: MouseEvent, tabId: string) {
  event.preventDefault();
  contextMenu.value = {
    visible: true,
    x: event.clientX + 4,
    y: event.clientY + 4,
    tabId
  };
}

function closeContextMenu() {
  contextMenu.value = { visible: false, x: 0, y: 0, tabId: null };
}

function startRename(tabId: string) {
  const tab = editorStore.sortedTabs.find(t => t.id === tabId);
  if (!tab) return;

  renaming.value = { tabId, name: tab.name };
  closeContextMenu();

  setTimeout(() => {
    renameInput.value?.focus();
    renameInput.value?.select();
  }, 0);
}

function confirmRename() {
  if (renaming.value && renaming.value.name.trim()) {
    editorStore.renameTab(renaming.value.tabId, renaming.value.name.trim());
  }
  renaming.value = null;
}

function cancelRename() {
  renaming.value = null;
}

function handleRenameKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault();
    event.stopPropagation();
    confirmRename();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    cancelRename();
  }
}

function handleDeleteTab(tabId: string) {
  closeContextMenu();
  // Emit event to parent for deletion dialog (Phase 7)
  emit('request-delete', tabId);
}

function handleAddNewLine(tabId: string) {
  closeContextMenu();
  // Emit event to parent to create a new line in this tab
  emit('add-new-line', tabId);
}

// Tab drag-drop for reordering
function handleTabDragStart(event: DragEvent, tabId: string) {
  draggingTabId.value = tabId;
  event.dataTransfer!.effectAllowed = 'move';
  event.dataTransfer!.setData('text/plain', tabId);
}

function handleTabDragOver(event: DragEvent, tabId: string) {
  event.preventDefault();
  // Handle tab reordering
  if (draggingTabId.value && draggingTabId.value !== tabId) {
    dragOverTabId.value = tabId;
  }
  // Handle node drops
  if (event.dataTransfer?.types.includes('application/x-node-id')) {
    event.dataTransfer.dropEffect = 'move';
    dragOverTabId.value = tabId;
  }
}

function handleTabDragLeave() {
  dragOverTabId.value = null;
}

function handleTabDrop(event: DragEvent, targetTabId: string) {
  event.preventDefault();

  // Handle node drop (reassignment)
  const nodeId = event.dataTransfer?.getData('application/x-node-id');
  if (nodeId) {
    editorStore.assignNodeToTab(nodeId, targetTabId);
    dragOverTabId.value = null;
    return;
  }

  // Handle tab reordering
  if (draggingTabId.value && draggingTabId.value !== targetTabId) {
    const tabs = [...editorStore.sortedTabs];
    const dragIndex = tabs.findIndex(t => t.id === draggingTabId.value);
    const dropIndex = tabs.findIndex(t => t.id === targetTabId);

    if (dragIndex !== -1 && dropIndex !== -1) {
      const [moved] = tabs.splice(dragIndex, 1);
      if (moved) {
        tabs.splice(dropIndex, 0, moved);
        editorStore.reorderTabs(tabs.map(t => t.id));
      }
    }
  }
  draggingTabId.value = null;
  dragOverTabId.value = null;
}

function handleTabDragEnd() {
  draggingTabId.value = null;
  dragOverTabId.value = null;
}

// Close context menu on click outside
function handleClickOutside(event: MouseEvent) {
  const target = event.target as HTMLElement;
  if (!target.closest('.tab-bar__context-menu')) {
    closeContextMenu();
  }
}

const emit = defineEmits<{
  'request-delete': [tabId: string];
  'add-new-line': [tabId: string];
}>();
</script>

<template>
  <div class="tab-bar" @click="handleClickOutside">
    <!-- Regular tabs -->
    <div
      v-for="tab in editorStore.sortedTabs"
      :key="tab.id"
      class="tab-bar__tab"
      :class="{
        'tab-bar__tab--active': editorStore.activeTabId === tab.id,
        'tab-bar__tab--drag-over': dragOverTabId === tab.id
      }"
      :style="{ '--tab-color': tab.color }"
      draggable="true"
      @click="handleTabClick(tab.id)"
      @contextmenu="handleContextMenu($event, tab.id)"
      @dragstart="handleTabDragStart($event, tab.id)"
      @dragover="handleTabDragOver($event, tab.id)"
      @dragleave="handleTabDragLeave"
      @drop="handleTabDrop($event, tab.id)"
      @dragend="handleTabDragEnd"
    >
      <!-- Rename input -->
      <input
        v-if="renaming?.tabId === tab.id"
        ref="renameInput"
        v-model="renaming.name"
        class="tab-bar__rename-input"
        @blur="confirmRename"
        @keydown="handleRenameKeydown"
        @click.stop
      />
      <!-- Tab name and count -->
      <template v-else>
        <span class="tab-bar__tab-name">{{ tab.name }}</span>
        <span class="tab-bar__tab-count">{{ tabNodeCounts[tab.id] || 0 }}</span>
      </template>
      <!-- Color indicator -->
      <span class="tab-bar__tab-color" :style="{ background: tab.color }"></span>
    </div>

    <!-- Divider -->
    <div class="tab-bar__divider"></div>

    <!-- Show All button -->
    <button
      class="tab-bar__show-all"
      :class="{ 'tab-bar__show-all--active': editorStore.isShowAllView }"
      @click="handleShowAllClick"
      title="Show all nodes from all tabs"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
        <circle cx="12" cy="12" r="3"/>
      </svg>
      All
    </button>

    <!-- Hybrid button -->
    <button
      class="tab-bar__show-all"
      :class="{ 'tab-bar__show-all--active': editorStore.isHybridView }"
      @click="handleHybridClick"
      title="Main tree with tab boxes"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="3" width="18" height="10" rx="1"/>
        <rect x="5" y="16" width="5" height="5" rx="1"/>
        <rect x="14" y="16" width="5" height="5" rx="1"/>
      </svg>
      Hybrid
    </button>

    <!-- Boxed All button -->
    <button
      class="tab-bar__show-all"
      :class="{ 'tab-bar__show-all--active': editorStore.isBoxedAllView }"
      @click="handleBoxedAllClick"
      title="Aggregated tab view with cross-tab connections"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="3" width="7" height="7"/>
        <rect x="14" y="3" width="7" height="7"/>
        <rect x="3" y="14" width="7" height="7"/>
        <rect x="14" y="14" width="7" height="7"/>
      </svg>
      Boxed
    </button>

    <!-- Add tab button -->
    <button class="tab-bar__add" @click="handleAddTab" title="Add new tab">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <line x1="12" y1="5" x2="12" y2="19"/>
        <line x1="5" y1="12" x2="19" y2="12"/>
      </svg>
    </button>

    <!-- Context menu -->
    <div
      v-if="contextMenu.visible"
      class="tab-bar__context-menu"
      :style="{ left: contextMenu.x + 'px', top: contextMenu.y + 'px' }"
      @click.stop
    >
      <button
        :disabled="contextMenu.tabId === TAB_DEFAULT"
        :class="{ 'tab-bar__context-menu--disabled': contextMenu.tabId === TAB_DEFAULT }"
        @click="contextMenu.tabId !== TAB_DEFAULT && startRename(contextMenu.tabId!)"
      >
        Rename
      </button>
      <button @click="handleAddNewLine(contextMenu.tabId!)">Add New Line</button>
      <button
        v-if="editorStore.sortedTabs.length > 1"
        class="tab-bar__context-menu--danger"
        @click="handleDeleteTab(contextMenu.tabId!)"
      >
        Delete
      </button>
    </div>
  </div>
</template>

<style scoped>
.tab-bar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px 8px;
  background: #252526;
  border-bottom: 1px solid #333;
  min-height: 32px;
  flex-shrink: 0;
}

.tab-bar__tab {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: #2d2d2d;
  border: 1px solid #333;
  border-radius: 4px 4px 0 0;
  border-bottom: none;
  cursor: pointer;
  font-size: 12px;
  color: #888;
  position: relative;
  user-select: none;
  transition: background-color 0.15s, color 0.15s;
}

.tab-bar__tab:hover {
  background: #3c3c3c;
  color: #ccc;
}

.tab-bar__tab--active {
  background: #1e1e1e;
  color: #fff;
  border-color: #444;
}

.tab-bar__tab--drag-over {
  background: #3b82f6;
  color: #fff;
}

.tab-bar__tab-name {
  max-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tab-bar__tab-count {
  font-size: 10px;
  color: #666;
  background: #1e1e1e;
  padding: 1px 4px;
  border-radius: 8px;
  min-width: 16px;
  text-align: center;
}

.tab-bar__tab--active .tab-bar__tab-count {
  background: #333;
  color: #888;
}

.tab-bar__tab-color {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 2px;
  opacity: 0.5;
}

.tab-bar__tab--active .tab-bar__tab-color {
  opacity: 1;
}

.tab-bar__rename-input {
  width: 80px;
  padding: 2px 4px;
  background: #1e1e1e;
  border: 1px solid #3b82f6;
  border-radius: 2px;
  color: #fff;
  font-size: 12px;
  outline: none;
}

.tab-bar__divider {
  width: 1px;
  height: 20px;
  background: #444;
  margin: 0 6px;
}

.tab-bar__show-all {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  color: #888;
  font-size: 11px;
  cursor: pointer;
  transition: all 0.15s;
}

.tab-bar__show-all:hover {
  background: #3c3c3c;
  color: #ccc;
}

.tab-bar__show-all--active {
  background: #3b82f6;
  color: #fff;
  border-color: #3b82f6;
}

.tab-bar__add {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: transparent;
  border: 1px solid #444;
  border-radius: 4px;
  color: #888;
  cursor: pointer;
  transition: all 0.15s;
}

.tab-bar__add:hover {
  background: #3b82f6;
  border-color: #3b82f6;
  color: #fff;
}

.tab-bar__context-menu {
  position: fixed;
  background: #fff;
  border: 1px solid #ddd;
  border-radius: 4px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  z-index: 1000;
  min-width: 120px;
  overflow: hidden;
}

.tab-bar__context-menu button {
  display: block;
  width: 100%;
  padding: 8px 16px;
  text-align: left;
  background: none;
  border: none;
  cursor: pointer;
  font-size: 13px;
  color: #374151;
}

.tab-bar__context-menu button:hover {
  background: #f3f4f6;
}

.tab-bar__context-menu--danger {
  color: #dc2626 !important;
}

.tab-bar__context-menu--danger:hover {
  background: #fef2f2 !important;
}

.tab-bar__context-menu--disabled {
  opacity: 0.5;
  cursor: not-allowed !important;
}

.tab-bar__context-menu--disabled:hover {
  background: transparent !important;
}
</style>
