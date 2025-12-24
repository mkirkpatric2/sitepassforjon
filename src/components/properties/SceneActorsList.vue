<script setup lang="ts">
/**
 * SceneActorsList Component
 *
 * Displays all actor groups in the scene with expandable texture lists.
 */
import { ref, computed } from 'vue';
import { useDialogStore } from '@/stores/dialogStore';
import { useAssetStore } from '@/stores/assetStore';

const dialogStore = useDialogStore();
const assetStore = useAssetStore();

const emit = defineEmits<{
  (e: 'add-texture', groupName: string): void;
}>();

/** Track which groups are expanded */
const expandedGroups = ref<Set<string>>(new Set());

/** All actor groups */
const actorGroups = computed(() => {
  return Object.values(dialogStore.actorGroupRegistry.groups);
});

function toggleGroup(name: string) {
  if (expandedGroups.value.has(name)) {
    expandedGroups.value.delete(name);
  } else {
    expandedGroups.value.add(name);
  }
}

function isExpanded(name: string): boolean {
  return expandedGroups.value.has(name);
}

function removeGroup(name: string) {
  if (confirm(`Remove actor group "${name}" and all its textures?`)) {
    dialogStore.removeActorGroup(name);
  }
}

function removeTexture(groupName: string, textureKey: string) {
  dialogStore.removeTextureFromGroup(groupName, textureKey);
}

function getDataUrl(filename: string): string {
  return assetStore.getDataUrl(filename) || '';
}

/** Get the export ID for display */
function getExportId(_groupName: string, textureKey: string, _textures: Record<string, unknown>): string {
  return textureKey;
}

function addTextureToGroup(groupName: string) {
  emit('add-texture', groupName);
}
</script>

<template>
  <div class="scene-actors-list">
    <div
      v-for="group in actorGroups"
      :key="group.name"
      class="actor-group"
    >
      <div class="group-header" @click="toggleGroup(group.name)">
        <span class="expand-icon">{{ isExpanded(group.name) ? '▼' : '▶' }}</span>
        <span class="group-name">{{ group.name }}</span>
        <span class="texture-count">({{ Object.keys(group.textures).length }})</span>
        <button
          class="group-remove"
          @click.stop="removeGroup(group.name)"
          title="Remove group"
        >×</button>
      </div>

      <div v-if="isExpanded(group.name)" class="group-content">
        <div
          v-for="(tex, key) in group.textures"
          :key="key"
          class="texture-item"
        >
          <img
            v-if="getDataUrl(tex.filename)"
            :src="getDataUrl(tex.filename)"
            class="texture-thumb"
            :alt="tex.filename"
          />
          <div v-else class="texture-thumb texture-thumb--missing">?</div>
          <div class="texture-info">
            <span class="texture-key">{{ key }}</span>
            <span class="export-id">→ {{ getExportId(group.name, key, group.textures) }}</span>
          </div>
          <button
            class="texture-remove"
            @click="removeTexture(group.name, key)"
            title="Remove texture"
          >×</button>
        </div>

        <button class="add-texture-btn" @click="addTextureToGroup(group.name)">
          + Add Texture
        </button>

        <div class="group-scale">
          <span class="scale-label">Scale:</span>
          <span class="scale-value">{{ group.defaultScale }}</span>
        </div>
      </div>
    </div>

    <p v-if="actorGroups.length === 0" class="empty-state">
      No actors. Click "+ Add" to create an actor group.
    </p>
  </div>
</template>

<style scoped>
.scene-actors-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.actor-group {
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  overflow: hidden;
}

.group-header {
  display: flex;
  align-items: center;
  padding: 8px;
  cursor: pointer;
  gap: 6px;
}

.group-header:hover {
  background: #353535;
}

.expand-icon {
  font-size: 10px;
  color: #888;
  width: 12px;
}

.group-name {
  font-size: 13px;
  font-weight: 500;
  color: #eee;
  flex: 1;
}

.texture-count {
  font-size: 11px;
  color: #888;
}

.group-remove {
  width: 20px;
  height: 20px;
  padding: 0;
  background: transparent;
  color: #888;
  border: none;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
  line-height: 1;
}

.group-remove:hover {
  background: #dc2626;
  color: white;
}

.group-content {
  padding: 8px;
  padding-top: 0;
  border-top: 1px solid #3a3a3a;
}

.texture-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px;
  margin-bottom: 4px;
  background: #252525;
  border-radius: 4px;
}

.texture-thumb {
  width: 32px;
  height: 32px;
  object-fit: contain;
  background: #1a1a1a;
  border-radius: 2px;
  flex-shrink: 0;
}

.texture-thumb--missing {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #f59e0b;
  font-size: 14px;
  border: 1px dashed #f59e0b;
}

.texture-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.texture-key {
  font-size: 12px;
  color: #ddd;
  font-weight: 500;
}

.export-id {
  font-size: 10px;
  color: #888;
  font-family: monospace;
}

.texture-remove {
  width: 18px;
  height: 18px;
  padding: 0;
  background: transparent;
  color: #888;
  border: none;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  line-height: 1;
  flex-shrink: 0;
}

.texture-remove:hover {
  background: #dc2626;
  color: white;
}

.add-texture-btn {
  width: 100%;
  padding: 6px;
  margin-top: 4px;
  background: transparent;
  border: 1px dashed #555;
  border-radius: 4px;
  color: #888;
  font-size: 11px;
  cursor: pointer;
}

.add-texture-btn:hover {
  border-color: #3b82f6;
  color: #3b82f6;
}

.group-scale {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid #3a3a3a;
}

.scale-label {
  font-size: 10px;
  color: #666;
  text-transform: uppercase;
}

.scale-value {
  font-size: 11px;
  color: #888;
  font-family: monospace;
}

.empty-state {
  padding: 12px;
  text-align: center;
  color: #666;
  font-size: 12px;
  font-style: italic;
}
</style>
