<script setup lang="ts">
/**
 * TabBoxNode Component
 *
 * Custom Vue Flow node for displaying an aggregated tab box in boxed-all view.
 * Shows tab name, node count, and cross-tab connection summary.
 */
import { computed } from 'vue';
import { Handle, Position } from '@vue-flow/core';
import type { TabBoxNodeData } from '@/types';
import { computeBoxSize } from '@/utils/boxedLayout';

interface Props {
  data: TabBoxNodeData;
  selected?: boolean;
}

const props = defineProps<Props>();

const boxSize = computed(() => computeBoxSize(props.data.nodeCount));

const tooltipText = computed(() => {
  const { tabName, nodeCount, incomingCount, outgoingCount } = props.data;
  return `${tabName}\n${nodeCount} node${nodeCount !== 1 ? 's' : ''}\n${incomingCount} in, ${outgoingCount} out`;
});

/** Lighter tint of tab color for background */
const tintedBackground = computed(() => {
  const hex = props.data.tabColor.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  // Mix with white at 15% opacity
  const mix = (c: number) => Math.round(c + (255 - c) * 0.85);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
});
</script>

<template>
  <div
    class="tab-box-node"
    :class="{ 'tab-box-node--selected': selected }"
    :style="{
      width: boxSize.width + 'px',
      height: boxSize.height + 'px',
      '--tab-color': data.tabColor,
      backgroundColor: tintedBackground
    }"
    :title="tooltipText"
  >
    <!-- Input handle (top) -->
    <Handle
      type="target"
      :position="Position.Top"
      class="tab-box-node__handle tab-box-node__handle--input"
    />

    <!-- Node content -->
    <div class="tab-box-node__content">
      <span class="tab-box-node__name">{{ data.tabName }}</span>
      <span class="tab-box-node__count">{{ data.nodeCount }} node{{ data.nodeCount !== 1 ? 's' : '' }}</span>
      <span class="tab-box-node__connections">
        {{ data.incomingCount }} in / {{ data.outgoingCount }} out
      </span>
    </div>

    <!-- Output handle (bottom) -->
    <Handle
      type="source"
      :position="Position.Bottom"
      class="tab-box-node__handle tab-box-node__handle--output"
    />
  </div>
</template>

<style scoped>
.tab-box-node {
  border: 3px solid var(--tab-color, #3b82f6);
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.15);
  cursor: pointer;
  transition: box-shadow 0.15s, transform 0.15s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tab-box-node:hover {
  box-shadow: 0 6px 12px rgba(0, 0, 0, 0.2);
  transform: translateY(-2px);
}

.tab-box-node--selected {
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--tab-color, #3b82f6) 40%, transparent);
}

.tab-box-node__content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
}

.tab-box-node__name {
  font-weight: 700;
  font-size: 16px;
  color: #1f2937;
}

.tab-box-node__count {
  font-size: 13px;
  color: #4b5563;
}

.tab-box-node__connections {
  font-size: 11px;
  color: #6b7280;
  font-style: italic;
}

.tab-box-node__handle {
  width: 14px;
  height: 14px;
  border: 2px solid #ffffff;
  border-radius: 50%;
}

.tab-box-node__handle--input {
  background: var(--tab-color, #6b7280);
}

.tab-box-node__handle--output {
  background: var(--tab-color, #3b82f6);
}
</style>
