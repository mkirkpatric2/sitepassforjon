<script setup lang="ts">
/**
 * TabDeleteModal Component
 *
 * Modal for confirming tab deletion and choosing where to move nodes.
 */
import { ref, computed } from 'vue';
import { useEditorStore } from '@/stores/editorStore';

const props = defineProps<{
  tabId: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'confirm', targetTabId: string): void;
}>();

const editorStore = useEditorStore();

/** Target tab for nodes */
const selectedTargetTab = ref('');

/** Tab being deleted */
const tabToDelete = computed(() => {
  return editorStore.sortedTabs.find(t => t.id === props.tabId);
});

/** Nodes in the tab being deleted */
const nodeCount = computed(() => {
  return editorStore.getNodesInTab(props.tabId).length;
});

/** Available target tabs (excluding the one being deleted) */
const availableTabs = computed(() => {
  return editorStore.sortedTabs.filter(t => t.id !== props.tabId);
});

/** Initialize with first available tab */
if (availableTabs.value.length > 0 && availableTabs.value[0]) {
  selectedTargetTab.value = availableTabs.value[0].id;
}

function confirm() {
  emit('confirm', selectedTargetTab.value);
}
</script>

<template>
  <div class="modal-overlay" @click.self="$emit('close')">
    <div class="modal">
      <h3 class="modal-title">Delete Tab</h3>

      <p class="modal-message">
        Delete "{{ tabToDelete?.name }}"?
      </p>

      <p v-if="nodeCount > 0" class="modal-warning">
        This tab contains {{ nodeCount }} node{{ nodeCount > 1 ? 's' : '' }}.
        Choose where to move them:
      </p>

      <div v-if="nodeCount > 0" class="field">
        <label class="field-label">Move nodes to:</label>
        <select v-model="selectedTargetTab" class="field-select">
          <option
            v-for="tab in availableTabs"
            :key="tab.id"
            :value="tab.id"
          >
            {{ tab.name }} ({{ editorStore.getNodesInTab(tab.id).length }} nodes)
          </option>
        </select>
      </div>

      <div class="actions">
        <button class="cancel-btn" @click="$emit('close')">Cancel</button>
        <button class="delete-btn" @click="confirm">
          Delete Tab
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
  width: 340px;
  max-width: 90vw;
}

.modal-title {
  margin: 0 0 12px;
  font-size: 16px;
  font-weight: 600;
  color: #eee;
}

.modal-message {
  margin: 0 0 12px;
  font-size: 14px;
  color: #ccc;
}

.modal-warning {
  margin: 0 0 12px;
  font-size: 13px;
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.1);
  padding: 8px 12px;
  border-radius: 4px;
}

.field {
  margin-bottom: 16px;
}

.field-label {
  display: block;
  font-size: 12px;
  color: #888;
  margin-bottom: 6px;
}

.field-select {
  width: 100%;
  padding: 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #ccc;
  font-size: 13px;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}

.cancel-btn {
  padding: 8px 16px;
  background: #333;
  border: 1px solid #444;
  border-radius: 4px;
  color: #ccc;
  font-size: 13px;
  cursor: pointer;
}

.cancel-btn:hover {
  background: #3c3c3c;
}

.delete-btn {
  padding: 8px 16px;
  background: #dc2626;
  border: none;
  border-radius: 4px;
  color: white;
  font-size: 13px;
  cursor: pointer;
}

.delete-btn:hover {
  background: #b91c1c;
}
</style>
