<script setup lang="ts">
/**
 * PreviewControls Component
 *
 * Controls for preview mode: edit mode toggle, skip animations checkbox.
 */
import { computed } from 'vue';
import { useEditorStore } from '@/stores/editorStore';

const editorStore = useEditorStore();

const isEditMode = computed(() => editorStore.isEditMode);
const skipAnimations = computed({
  get: () => editorStore.skipAnimations,
  set: (val: boolean) => editorStore.setSkipAnimations(val)
});

function toggleEditMode() {
  editorStore.toggleEditMode();
}
</script>

<template>
  <div class="preview-controls">
    <button
      class="edit-mode-btn"
      :class="{ 'edit-mode-btn--active': isEditMode }"
      title="Toggle edit mode for drag-drop positioning"
      @click="toggleEditMode"
    >
      <span class="edit-icon">✎</span>
      <span class="edit-label">{{ isEditMode ? 'Exit Edit' : 'Edit Mode' }}</span>
    </button>

    <label class="skip-checkbox">
      <input v-model="skipAnimations" type="checkbox" />
      <span>Skip animations</span>
    </label>
  </div>
</template>

<style scoped>
.preview-controls {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 6px 12px;
  background: #1e1e1e;
  border-bottom: 1px solid #333;
}

.edit-mode-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: #3b3b3b;
  border: 1px solid #555;
  border-radius: 4px;
  color: #ccc;
  font-size: 11px;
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
  font-size: 12px;
}

.edit-label {
  font-size: 11px;
}

.skip-checkbox {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #999;
  cursor: pointer;
}

.skip-checkbox input {
  margin: 0;
  cursor: pointer;
}

.skip-checkbox:hover {
  color: #ccc;
}
</style>
