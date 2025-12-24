<script setup lang="ts">
/**
 * TabChoicePopup Component
 *
 * Popup for selecting which tab to add a new line to.
 * Shows "New Tab" option + buttons for each existing tab.
 */
import { useEditorStore } from '@/stores/editorStore';

defineProps<{
  x: number;
  y: number;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'select', tabId: string): void;
}>();

const editorStore = useEditorStore();

function selectNewTab() {
  emit('select', '__new__');
}

function selectTab(tabId: string) {
  emit('select', tabId);
}
</script>

<template>
  <div class="popup-overlay" @click.self="$emit('close')">
    <div class="popup" :style="{ left: x + 'px', top: y + 'px' }">
      <div class="popup-title">Add line to:</div>
      <button class="popup-btn popup-btn--new" @click="selectNewTab">
        + New Tab
      </button>
      <div class="popup-divider"></div>
      <button
        v-for="tab in editorStore.sortedTabs"
        :key="tab.id"
        class="popup-btn"
        :style="{ '--tab-color': tab.color }"
        @click="selectTab(tab.id)"
      >
        <span class="popup-btn__color" :style="{ background: tab.color }"></span>
        {{ tab.name }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.popup-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.3);
  display: flex;
  z-index: 1001;
}

.popup {
  position: absolute;
  background: #fff;
  border: 1px solid #ddd;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  padding: 8px 0;
  min-width: 160px;
  max-width: 240px;
}

.popup-title {
  padding: 4px 12px 8px;
  font-size: 11px;
  font-weight: 600;
  color: #6b7280;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.popup-divider {
  height: 1px;
  background: #e5e7eb;
  margin: 4px 0;
}

.popup-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  text-align: left;
  background: none;
  border: none;
  cursor: pointer;
  font-size: 13px;
  color: #374151;
}

.popup-btn:hover {
  background: #f3f4f6;
}

.popup-btn--new {
  color: #3b82f6;
  font-weight: 500;
}

.popup-btn--new:hover {
  background: #eff6ff;
}

.popup-btn__color {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  flex-shrink: 0;
}
</style>
