<script setup lang="ts">
/**
 * BoxedLegend Component
 *
 * Legend for boxed-all and hybrid views.
 * Includes layout toggle for hybrid view.
 */
import { computed } from 'vue';
import { useEditorStore } from '@/stores/editorStore';

const editorStore = useEditorStore();

const showLegend = computed(() =>
  editorStore.isBoxedAllView || editorStore.isHybridView
);

function toggleLayoutMode() {
  const newMode = editorStore.hybridLayoutMode === 'freeform' ? 'left-column' : 'freeform';
  editorStore.setHybridLayoutMode(newMode);
  editorStore.clearHybridBoxPositions();
}
</script>

<template>
  <div v-if="showLegend" class="boxed-legend">
    <!-- Dashed line legend (both views) -->
    <div class="boxed-legend__item">
      <span class="boxed-legend__line boxed-legend__line--dashed"></span>
      <span class="boxed-legend__label">
        {{ editorStore.isHybridView ? 'Box-to-box' : 'Cross-tab connection' }}
      </span>
    </div>

    <!-- Solid line legend (hybrid only) -->
    <div v-if="editorStore.isHybridView" class="boxed-legend__item">
      <span class="boxed-legend__line boxed-legend__line--solid"></span>
      <span class="boxed-legend__label">Box to/from Main</span>
    </div>

    <!-- Box legend (both views) -->
    <div class="boxed-legend__item">
      <span class="boxed-legend__box"></span>
      <span class="boxed-legend__label">Tab (size = node count)</span>
    </div>

    <!-- Layout toggle (hybrid only) -->
    <template v-if="editorStore.isHybridView">
      <div class="boxed-legend__divider"></div>
      <label class="boxed-legend__toggle">
        <input
          type="checkbox"
          :checked="editorStore.hybridLayoutMode === 'left-column'"
          @change="toggleLayoutMode"
        />
        <span class="boxed-legend__toggle-label">Left column layout</span>
      </label>
    </template>
  </div>
</template>

<style scoped>
.boxed-legend {
  position: absolute;
  bottom: 16px;
  right: 16px;
  background: rgba(255, 255, 255, 0.95);
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 12px 16px;
  font-size: 12px;
  z-index: 10;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.boxed-legend__item {
  display: flex;
  align-items: center;
  gap: 10px;
}

.boxed-legend__item + .boxed-legend__item {
  margin-top: 8px;
}

.boxed-legend__line {
  display: inline-block;
  width: 28px;
  height: 0;
}

.boxed-legend__line--dashed {
  border-top: 2px dashed #6b7280;
}

.boxed-legend__line--solid {
  border-top: 2px solid #6b7280;
}

.boxed-legend__box {
  display: inline-block;
  width: 20px;
  height: 14px;
  border: 2px solid #3b82f6;
  border-radius: 4px;
  background: rgba(59, 130, 246, 0.1);
}

.boxed-legend__label {
  color: #4b5563;
}

.boxed-legend__divider {
  height: 1px;
  background: #e5e7eb;
  margin: 10px 0;
}

.boxed-legend__toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.boxed-legend__toggle input {
  cursor: pointer;
  accent-color: #3b82f6;
}

.boxed-legend__toggle-label {
  color: #4b5563;
  user-select: none;
}
</style>
