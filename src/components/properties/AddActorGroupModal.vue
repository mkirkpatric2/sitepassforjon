<script setup lang="ts">
/**
 * AddActorGroupModal Component
 *
 * Modal for creating a new actor group with textures.
 */
import { ref, computed, watch } from 'vue';
import { useDialogStore } from '@/stores/dialogStore';
import { useAssetStore } from '@/stores/assetStore';

const props = defineProps<{
  /** Pre-fill group name for adding texture to existing group */
  existingGroupName?: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'created', groupName: string): void;
}>();

const dialogStore = useDialogStore();
const assetStore = useAssetStore();

/** Form state */
const groupName = ref(props.existingGroupName || '');
const defaultScale = ref(1.0);
const textures = ref<{ key: string; filename: string }[]>([{ key: '', filename: '' }]);

/** Whether we're adding to an existing group */
const isAddingToExisting = computed(() => !!props.existingGroupName);

/** Available textures from asset store */
const availableTextures = computed(() => assetStore.actorTextures);

/** Validation: name already exists */
const nameExists = computed(() => {
  if (isAddingToExisting.value) return false;
  return groupName.value.trim() in dialogStore.actorGroupRegistry.groups;
});

/** Validation: name is empty */
const nameEmpty = computed(() => !groupName.value.trim());

/** Validation error message */
const nameError = computed(() => {
  if (nameEmpty.value) return 'Name required';
  if (nameExists.value) return 'Name already exists';
  return '';
});

/** Check if form is valid */
const isValid = computed(() => {
  if (!isAddingToExisting.value && (nameEmpty.value || nameExists.value)) return false;
  // At least one texture with both key and filename
  return textures.value.some(t => t.key.trim() && t.filename);
});

/** Preview export IDs */
const previewExportIds = computed(() => {
  const validTextures = textures.value.filter(t => t.key.trim() && t.filename);
  if (validTextures.length === 0) return [];

  return validTextures.map(t => t.key.trim());
});

function addTextureEntry() {
  textures.value.push({ key: '', filename: '' });
}

function removeTextureEntry(index: number) {
  if (textures.value.length > 1) {
    textures.value.splice(index, 1);
  }
}

function create() {
  if (!isValid.value) return;

  const name = groupName.value.trim();

  if (!isAddingToExisting.value) {
    // Create new group
    dialogStore.addActorGroup(name, defaultScale.value);
  }

  // Add textures
  for (const tex of textures.value) {
    if (tex.key.trim() && tex.filename) {
      dialogStore.addTextureToGroup(name, tex.key.trim(), tex.filename);
    }
  }

  emit('created', name);
  emit('close');
}

/** Initialize scale from existing group */
watch(() => props.existingGroupName, (newName) => {
  if (newName) {
    groupName.value = newName;
    const group = dialogStore.actorGroupRegistry.groups[newName];
    if (group) {
      defaultScale.value = group.defaultScale;
    }
  }
}, { immediate: true });
</script>

<template>
  <div class="modal-overlay" @click.self="$emit('close')">
    <div class="modal">
      <h3 class="modal-title">
        {{ isAddingToExisting ? 'Add Texture' : 'Add Actor Group' }}
      </h3>

      <!-- Group Name -->
      <div v-if="!isAddingToExisting" class="field">
        <label class="field-label">Actor Name</label>
        <input
          v-model="groupName"
          type="text"
          class="field-input"
          :class="{ 'field-input--error': nameError && groupName }"
          placeholder="e.g., Bat, Player, Guard"
        />
        <span v-if="nameError && groupName" class="field-error">{{ nameError }}</span>
      </div>

      <div v-else class="field">
        <label class="field-label">Adding to</label>
        <div class="field-static">{{ groupName }}</div>
      </div>

      <!-- Textures -->
      <div class="field">
        <label class="field-label">Textures</label>
        <div class="texture-list">
          <div
            v-for="(tex, index) in textures"
            :key="index"
            class="texture-entry"
          >
            <input
              v-model="tex.key"
              type="text"
              class="key-input"
              placeholder="Key (e.g., idle)"
            />
            <select v-model="tex.filename" class="texture-select">
              <option value="">Select texture...</option>
              <option
                v-for="asset in availableTextures"
                :key="asset.filename"
                :value="asset.filename"
              >
                {{ asset.filename }}
              </option>
            </select>
            <button
              class="remove-btn"
              :disabled="textures.length === 1"
              @click="removeTextureEntry(index)"
            >×</button>
          </div>
        </div>
        <button class="add-btn" @click="addTextureEntry">+ Add Texture</button>
      </div>

      <!-- Default Scale (only for new groups) -->
      <div v-if="!isAddingToExisting" class="field">
        <label class="field-label">Default Scale</label>
        <input
          v-model.number="defaultScale"
          type="number"
          class="field-input field-input--small"
          min="0.1"
          max="5"
          step="0.1"
        />
      </div>

      <!-- Export Preview -->
      <div v-if="previewExportIds.length" class="preview">
        <label class="preview-label">Export Preview</label>
        <div class="preview-ids">
          <code v-for="id in previewExportIds" :key="id" class="preview-id">{{ id }}</code>
        </div>
      </div>

      <!-- Actions -->
      <div class="actions">
        <button class="cancel-btn" @click="$emit('close')">Cancel</button>
        <button class="create-btn" :disabled="!isValid" @click="create">
          {{ isAddingToExisting ? 'Add' : 'Create' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal {
  background: #1e1e1e;
  border: 1px solid #444;
  border-radius: 8px;
  padding: 20px;
  width: 400px;
  max-width: 90vw;
  max-height: 80vh;
  overflow-y: auto;
}

.modal-title {
  margin: 0 0 16px;
  font-size: 16px;
  font-weight: 600;
  color: #eee;
}

.field {
  margin-bottom: 16px;
}

.field-label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  color: #888;
  margin-bottom: 6px;
}

.field-input {
  width: 100%;
  padding: 8px 10px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #eee;
  font-size: 13px;
}

.field-input:focus {
  outline: none;
  border-color: #3b82f6;
}

.field-input--error {
  border-color: #ef4444;
}

.field-input--small {
  width: 80px;
}

.field-static {
  padding: 8px 10px;
  background: #252525;
  border-radius: 4px;
  color: #888;
  font-size: 13px;
}

.field-error {
  display: block;
  color: #ef4444;
  font-size: 11px;
  margin-top: 4px;
}

.texture-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.texture-entry {
  display: flex;
  gap: 6px;
  align-items: center;
}

.key-input {
  width: 80px;
  padding: 6px 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #eee;
  font-size: 12px;
}

.key-input:focus {
  outline: none;
  border-color: #3b82f6;
}

.texture-select {
  flex: 1;
  padding: 6px 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #eee;
  font-size: 12px;
  cursor: pointer;
}

.texture-select:focus {
  outline: none;
  border-color: #3b82f6;
}

.remove-btn {
  width: 24px;
  height: 24px;
  padding: 0;
  background: transparent;
  color: #888;
  border: none;
  border-radius: 4px;
  font-size: 16px;
  cursor: pointer;
  line-height: 1;
}

.remove-btn:hover:not(:disabled) {
  background: #dc2626;
  color: white;
}

.remove-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.add-btn {
  margin-top: 8px;
  padding: 6px 12px;
  background: transparent;
  border: 1px dashed #555;
  border-radius: 4px;
  color: #888;
  font-size: 11px;
  cursor: pointer;
}

.add-btn:hover {
  border-color: #3b82f6;
  color: #3b82f6;
}

.preview {
  margin-bottom: 16px;
  padding: 12px;
  background: #252525;
  border-radius: 4px;
}

.preview-label {
  display: block;
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  color: #666;
  margin-bottom: 8px;
}

.preview-ids {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.preview-id {
  padding: 4px 8px;
  background: #1a1a1a;
  border-radius: 4px;
  font-size: 11px;
  color: #10b981;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}

.cancel-btn {
  padding: 8px 16px;
  background: #3a3a3a;
  border: none;
  border-radius: 4px;
  color: #ccc;
  font-size: 13px;
  cursor: pointer;
}

.cancel-btn:hover {
  background: #444;
}

.create-btn {
  padding: 8px 16px;
  background: #3b82f6;
  border: none;
  border-radius: 4px;
  color: white;
  font-size: 13px;
  cursor: pointer;
}

.create-btn:hover:not(:disabled) {
  background: #2563eb;
}

.create-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
