<script setup lang="ts">
/**
 * PropertiesPanel Component
 *
 * Container for property editors. Shows content based on current selection type.
 */
import { computed } from 'vue';
import { useEditorStore } from '@/stores/editorStore';
import LineProperties from './LineProperties.vue';
import ActorProperties from './ActorProperties.vue';

const editorStore = useEditorStore();

const selectionType = computed(() => editorStore.selection.type);
</script>

<template>
  <div class="properties-panel">
    <!-- Line selected -->
    <LineProperties v-if="selectionType === 'line' || selectionType === 'none'" />

    <!-- Actor selected (regular or inherited) -->
    <ActorProperties v-else-if="selectionType === 'actor' || selectionType === 'inherited-actor'" />

    <!-- Choice selected (Phase 4 - later) -->
    <div v-else-if="selectionType === 'choice'" class="properties-panel__placeholder">
      <p>Choice properties (coming soon)</p>
    </div>
  </div>
</template>

<style scoped>
.properties-panel {
  width: 100%;
  height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.properties-panel__placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #666;
  font-style: italic;
}
</style>
