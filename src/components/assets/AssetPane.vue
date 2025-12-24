<script setup lang="ts">
/**
 * AssetPane Component
 *
 * Displays and manages assets by category (actors, backgrounds, textbox).
 * Supports tree view with folders, drag-drop upload, and thumbnail previews.
 */
import { ref, computed } from 'vue';
import { useAssetStore } from '@/stores/assetStore';
import type { AssetCategory, ProjectAsset } from '@/types';

const assetStore = useAssetStore();

// Current tab
const activeTab = ref<AssetCategory>('background');

// Folder state
const expandedFolders = ref<Set<string>>(new Set());
const uploadTargetFolder = ref<string | undefined>(undefined);
const showNewFolderDialog = ref(false);
const newFolderName = ref('');

/** Tree node for folder/asset display */
interface TreeNode {
  type: 'folder' | 'asset';
  name: string;
  path?: string;
  asset?: ProjectAsset;
  children?: TreeNode[];
  expanded: boolean;
}

// Folders for current tab
const currentFolders = computed(() => assetStore.getFolders(activeTab.value));

// Build tree structure for current tab
const assetTree = computed((): TreeNode[] => {
  const category = activeTab.value;

  const folders = assetStore.getFolders(category);
  const tree: TreeNode[] = [];

  // Add folders
  for (const folderPath of folders) {
    const folderAssets = assetStore.getAssetsInFolder(category, folderPath);
    tree.push({
      type: 'folder',
      name: folderPath,
      path: folderPath,
      expanded: expandedFolders.value.has(folderPath),
      children: folderAssets.map(asset => ({
        type: 'asset',
        name: asset.filename,
        asset,
        expanded: false
      }))
    });
  }

  // Add root-level assets
  const rootAssets = assetStore.getAssetsInFolder(category, undefined);
  for (const asset of rootAssets) {
    tree.push({
      type: 'asset',
      name: asset.filename,
      asset,
      expanded: false
    });
  }

  return tree;
});

// Count for asset bar
const assetCount = computed(() => assetStore.getAssetsByCategory(activeTab.value).length);

// Check if tree has any content
const hasTreeContent = computed(() => assetTree.value.length > 0);

// Drag state
const isDragging = ref(false);
const dragOverFolder = ref<string | null>(null);

// Tab definitions
const tabs: { id: AssetCategory; label: string }[] = [
  { id: 'actor', label: 'Actors' },
  { id: 'background', label: 'Backgrounds' },
  { id: 'textbox', label: 'Textbox' }
];

// Read-only mode for actor tab (no upload/delete)
const isReadOnly = computed(() => activeTab.value === 'actor');

// ============================================
// Folder Actions
// ============================================

function toggleFolder(path: string): void {
  if (expandedFolders.value.has(path)) {
    expandedFolders.value.delete(path);
  } else {
    expandedFolders.value.add(path);
  }
}

function createNewFolder(): void {
  const name = newFolderName.value.trim();
  if (!name) return;

  assetStore.createFolder(activeTab.value, name);
  newFolderName.value = '';
  showNewFolderDialog.value = false;
  expandedFolders.value.add(name);
}

// ============================================
// Asset Actions
// ============================================

async function handleDrop(event: DragEvent) {
  event.preventDefault();
  isDragging.value = false;

  // Check if dropping an asset onto a folder
  const assetFilename = event.dataTransfer?.getData('asset-filename');
  if (assetFilename && dragOverFolder.value !== null) {
    assetStore.moveAssetToFolder(assetFilename, dragOverFolder.value || undefined);
    dragOverFolder.value = null;
    return;
  }

  dragOverFolder.value = null;

  const files = event.dataTransfer?.files;
  if (!files) return;

  for (const file of Array.from(files)) {
    const result = await assetStore.addTexture(file, activeTab.value, uploadTargetFolder.value);
    if (!result) {
      alert(`Failed to add ${file.name}. Only PNG files are supported.`);
    }
  }
}

function handleDragOver(event: DragEvent) {
  event.preventDefault();
  isDragging.value = true;
}

function handleDragLeave() {
  isDragging.value = false;
  dragOverFolder.value = null;
}

async function handleFileSelect(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = input.files;
  if (!files) return;

  for (const file of Array.from(files)) {
    const result = await assetStore.addTexture(file, activeTab.value, uploadTargetFolder.value);
    if (!result) {
      alert(`Failed to add ${file.name}. Only PNG files are supported.`);
    }
  }

  input.value = '';
}

function removeAsset(filename: string) {
  if (confirm(`Remove ${filename}?`)) {
    assetStore.removeAsset(filename);
  }
}

function removeFolder(folderPath: string) {
  const removed = assetStore.removeFolder(activeTab.value, folderPath);
  if (!removed) {
    alert('Cannot remove folder with assets. Remove assets first.');
  }
}

// ============================================
// Drag Handlers
// ============================================

function handleTabsWheel(event: WheelEvent) {
  const container = event.currentTarget as HTMLElement;
  if (container) {
    event.preventDefault();
    container.scrollLeft += event.deltaY;
  }
}

function handleAssetDragStart(event: DragEvent, category: AssetCategory, filename: string, actorId?: string) {
  if (!event.dataTransfer) {
    console.warn('[DnD:AssetPane] Drag start failed: no dataTransfer');
    return;
  }
  console.log('[DnD:AssetPane] Drag start:', { category, filename, actorId });
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('asset-category', category);
  event.dataTransfer.setData('asset-filename', filename);
  if (actorId) {
    event.dataTransfer.setData('asset-actor-id', actorId);
  }
}

function handleFolderDragOver(event: DragEvent, folderPath: string) {
  event.preventDefault();
  event.stopPropagation();
  dragOverFolder.value = folderPath;
}

function handleFolderDragLeave() {
  dragOverFolder.value = null;
}

function handleFolderDrop(event: DragEvent, folderPath: string) {
  event.preventDefault();
  event.stopPropagation();

  const assetFilename = event.dataTransfer?.getData('asset-filename');
  if (assetFilename) {
    assetStore.moveAssetToFolder(assetFilename, folderPath);
  }
  dragOverFolder.value = null;
}

function handleRootDragOver(event: DragEvent) {
  event.preventDefault();
  dragOverFolder.value = '';
}

function handleRootDrop(event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();

  const assetFilename = event.dataTransfer?.getData('asset-filename');
  if (assetFilename) {
    assetStore.moveAssetToFolder(assetFilename, undefined);
  }
  dragOverFolder.value = null;
}

</script>

<template>
  <div class="asset-pane">
    <!-- Tabs -->
    <div class="tabs" @wheel="handleTabsWheel">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        class="tab"
        :class="{ 'tab--active': activeTab === tab.id }"
        @click="activeTab = tab.id"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- Toolbar (hidden for read-only tabs) -->
    <div v-if="!isReadOnly" class="toolbar">
      <button class="toolbar-btn" @click="showNewFolderDialog = true">+ Folder</button>
    </div>

    <!-- Drop zone with tree view -->
    <div
      class="drop-zone"
      :class="{ 'drop-zone--active': isDragging }"
      @drop="handleDrop"
      @dragover="handleDragOver"
      @dragleave="handleDragLeave"
    >
      <!-- Asset tree (backgrounds, textbox) -->
      <div v-if="hasTreeContent" class="asset-tree">
          <template v-for="node in assetTree" :key="node.path || node.name">
            <!-- Folder -->
            <div
              v-if="node.type === 'folder'"
              class="tree-folder"
              :class="{ 'tree-folder--dragover': dragOverFolder === node.path }"
              @dragover="handleFolderDragOver($event, node.path!)"
              @dragleave="handleFolderDragLeave"
              @drop="handleFolderDrop($event, node.path!)"
            >
              <div class="tree-folder-header" @click="toggleFolder(node.path!)">
                <span class="folder-icon">{{ node.expanded ? '▼' : '▶' }}</span>
                <span class="folder-name">{{ node.name }}</span>
                <span class="folder-count">({{ node.children?.length || 0 }})</span>
                <button v-if="!isReadOnly" class="folder-remove" @click.stop="removeFolder(node.path!)">×</button>
              </div>
              <div v-if="node.expanded" class="tree-folder-contents">
                <div
                  v-for="child in node.children"
                  :key="child.name"
                  class="asset-item"
                  :title="child.asset!.filename"
                  draggable="true"
                  @dragstart="handleAssetDragStart($event, activeTab, child.asset!.filename)"
                >
                  <img :src="child.asset!.dataUrl" :alt="child.name" class="asset-thumb" />
                  <span class="asset-name">{{ child.name }}</span>
                  <button v-if="!isReadOnly" class="asset-remove" @click="removeAsset(child.asset!.filename)">×</button>
                </div>
              </div>
            </div>

            <!-- Root-level asset -->
            <div
              v-else
              class="asset-item"
              :title="node.asset!.filename"
              draggable="true"
              @dragstart="handleAssetDragStart($event, activeTab, node.asset!.filename)"
              @dragover="handleRootDragOver"
              @drop="handleRootDrop"
            >
              <img :src="node.asset!.dataUrl" :alt="node.name" class="asset-thumb" />
              <span class="asset-name">{{ node.name }}</span>
              <button v-if="!isReadOnly" class="asset-remove" @click="removeAsset(node.asset!.filename)">×</button>
            </div>
          </template>
        </div>

      <!-- Empty state for read-only (actor) tab -->
      <div v-else-if="isReadOnly" class="drop-prompt">
        <p>No actor textures</p>
        <p class="drop-prompt__hint">Add textures in other tabs, then create actor groups in Properties panel</p>
      </div>

      <!-- Empty state for editable tabs -->
      <div v-else class="drop-prompt">
        <p>Drop PNG files here</p>
        <p class="drop-prompt__hint">or</p>
        <label class="upload-btn">
          Browse
          <input type="file" accept="image/png" multiple hidden @change="handleFileSelect" />
        </label>
      </div>
    </div>

    <!-- Upload bar with folder picker (hidden for read-only tabs) -->
    <div v-if="!isReadOnly" class="upload-bar">
      <select v-model="uploadTargetFolder" class="folder-picker">
        <option :value="undefined">/ (root)</option>
        <option v-for="folder in currentFolders" :key="folder" :value="folder">{{ folder }}</option>
      </select>
      <label class="upload-btn upload-btn--small">
        + Add
        <input type="file" accept="image/png" multiple hidden @change="handleFileSelect" />
      </label>
      <span class="asset-count">{{ assetCount }} file(s)</span>
    </div>

    <!-- New Folder Dialog -->
    <div v-if="showNewFolderDialog" class="dialog-overlay" @click.self="showNewFolderDialog = false">
      <div class="dialog">
        <h3>New Folder</h3>
        <input
          v-model="newFolderName"
          type="text"
          placeholder="Folder name"
          @keyup.enter="createNewFolder"
        />
        <div class="dialog-actions">
          <button @click="showNewFolderDialog = false">Cancel</button>
          <button @click="createNewFolder" :disabled="!newFolderName.trim()">Create</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.asset-pane {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 8px;
}

.tabs {
  display: flex;
  gap: 4px;
  margin-bottom: 8px;
  overflow-x: auto;
  flex-wrap: nowrap;
  scrollbar-width: thin;
}

.tabs::-webkit-scrollbar {
  height: 4px;
}

.tabs::-webkit-scrollbar-thumb {
  background: #555;
  border-radius: 2px;
}

.tab {
  flex: 1 0 auto;
  padding: 6px 8px;
  white-space: nowrap;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #888;
  font-size: 10px;
  cursor: pointer;
  transition: all 0.15s;
}

.tab:hover {
  background: #3a3a3a;
}

.tab--active {
  background: #3b82f6;
  border-color: #3b82f6;
  color: white;
}

.toolbar {
  display: flex;
  gap: 4px;
  margin-bottom: 8px;
}

.toolbar-btn {
  padding: 4px 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #888;
  font-size: 10px;
  cursor: pointer;
}

.toolbar-btn:hover {
  background: #3a3a3a;
  color: #ccc;
}

.drop-zone {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  border: 2px dashed #444;
  border-radius: 6px;
  padding: 8px;
  transition: all 0.15s;
}

.drop-zone--active {
  border-color: #3b82f6;
  background: rgba(59, 130, 246, 0.1);
}

.asset-tree {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tree-folder {
  border: 1px solid #333;
  border-radius: 4px;
  overflow: hidden;
}

.tree-folder--dragover {
  border-color: #3b82f6;
  background: rgba(59, 130, 246, 0.1);
}

.tree-folder-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  background: #2a2a2a;
  cursor: pointer;
  user-select: none;
}

.tree-folder-header:hover {
  background: #333;
}

.folder-icon {
  font-size: 10px;
  color: #666;
  width: 12px;
}

.folder-name {
  font-size: 11px;
  color: #ccc;
}

.folder-count {
  font-size: 10px;
  color: #666;
  margin-left: auto;
}

.folder-remove {
  width: 16px;
  height: 16px;
  padding: 0;
  background: transparent;
  border: none;
  color: #666;
  font-size: 14px;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s;
}

.tree-folder-header:hover .folder-remove {
  opacity: 1;
}

.folder-remove:hover {
  color: #dc2626;
}

.tree-folder-contents {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px;
  padding: 4px;
  background: #1a1a1a;
}

.asset-item {
  position: relative;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  padding: 4px;
  text-align: center;
}

.asset-thumb {
  width: 100%;
  height: 50px;
  object-fit: contain;
  background: #1a1a1a;
  border-radius: 2px;
}

.asset-name {
  display: block;
  font-size: 9px;
  color: #888;
  margin-top: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asset-remove {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 16px;
  height: 16px;
  padding: 0;
  background: #dc2626;
  border: none;
  border-radius: 50%;
  color: white;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s;
}

.asset-item:hover .asset-remove {
  opacity: 1;
}

.asset-item--warning {
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.1);
}

.asset-thumb--missing {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #2a2a2a;
  border: 1px dashed #555;
}

.missing-icon {
  font-size: 20px;
  color: #f59e0b;
  font-weight: bold;
}

.drop-prompt {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #666;
  font-size: 12px;
}

.drop-prompt__hint {
  margin: 8px 0;
  color: #555;
}

.upload-btn {
  padding: 8px 16px;
  background: #3b82f6;
  border-radius: 4px;
  color: white;
  font-size: 12px;
  cursor: pointer;
}

.upload-btn:hover {
  background: #2563eb;
}

.upload-btn--small {
  padding: 4px 12px;
  font-size: 11px;
}

.upload-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid #333;
}

.folder-picker {
  padding: 4px 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #ccc;
  font-size: 10px;
  max-width: 80px;
}

.asset-count {
  font-size: 10px;
  color: #666;
}

.dialog-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.dialog {
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 8px;
  padding: 16px;
  min-width: 250px;
}

.dialog h3 {
  margin: 0 0 12px;
  font-size: 14px;
  color: #fff;
}

.dialog input {
  width: 100%;
  padding: 8px;
  background: #1a1a1a;
  border: 1px solid #444;
  border-radius: 4px;
  color: #fff;
  font-size: 12px;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}

.dialog-actions button {
  padding: 6px 12px;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
}

.dialog-actions button:first-child {
  background: #444;
  border: none;
  color: #ccc;
}

.dialog-actions button:last-child {
  background: #3b82f6;
  border: none;
  color: white;
}

.dialog-actions button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
