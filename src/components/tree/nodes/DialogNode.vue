<script setup lang="ts">
/**
 * DialogNode Component
 *
 * Custom Vue Flow node for displaying a dialog line.
 * Shows speaker, text preview, and connection handles.
 * Supports drag-to-resize with dynamic font scaling.
 */
import { computed, ref, nextTick } from 'vue';
import { Handle, Position } from '@vue-flow/core';
import { NodeResizer } from '@vue-flow/node-resizer';
import '@vue-flow/node-resizer/dist/style.css';
import type { DialogLine } from '@/types';
import { useDialogStore } from '@/stores/dialogStore';

const DEFAULT_WIDTH = 200;
const BASE_FONT_SIZE = 13;
const SCALE_RATE = 0.5;
const MAX_FONT_SIZE = 20;

interface Props {
  data: {
    line: DialogLine;
    isStart: boolean;
    hasErrors: boolean;
    hasWarnings: boolean;
    width?: number;
    height?: number;
    tabColor?: string;
    isShowAll?: boolean;
  };
  selected?: boolean;
}

const props = defineProps<Props>();

const dialogStore = useDialogStore();

// Inline editing state
const editingField = ref<'speaker' | 'text' | null>(null);
const editValue = ref('');
const speakerInputRef = ref<HTMLInputElement | null>(null);
const textInputRef = ref<HTMLTextAreaElement | null>(null);

/** Dynamic font size based on node width */
const fontSize = computed(() => {
  const width = props.data.width ?? DEFAULT_WIDTH;
  if (width <= DEFAULT_WIDTH) return BASE_FONT_SIZE;
  const scaled = BASE_FONT_SIZE * (1 + ((width - DEFAULT_WIDTH) / DEFAULT_WIDTH) * SCALE_RATE);
  return Math.min(scaled, MAX_FONT_SIZE);
});

/** Text preview - show full text, CSS handles truncation */
const textPreview = computed(() => {
  return props.data.line.text || '(empty)';
});

/** Speaker display */
const speakerDisplay = computed(() => {
  return props.data.line.speaker || 'Narrator';
});

/** Has choices? */
const hasChoices = computed(() => {
  return props.data.line.choices && props.data.line.choices.length > 0;
});

/** Choice count */
const choiceCount = computed(() => {
  return props.data.line.choices?.length ?? 0;
});

function startEditSpeaker() {
  editingField.value = 'speaker';
  editValue.value = props.data.line.speaker;
  nextTick(() => {
    const input = speakerInputRef.value;
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  });
}

function startEditText() {
  editingField.value = 'text';
  editValue.value = props.data.line.text;
  nextTick(() => {
    const textarea = textInputRef.value;
    if (textarea) {
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    }
  });
}

function commitEdit() {
  if (!editingField.value) return;
  const field = editingField.value;
  const lineId = props.data.line.id;

  if (field === 'speaker') {
    dialogStore.updateLine(lineId, { speaker: editValue.value });
  } else {
    dialogStore.updateLine(lineId, { text: editValue.value });
  }

  editingField.value = null;
  editValue.value = '';
}

function cancelEdit() {
  editingField.value = null;
  editValue.value = '';
}
</script>

<template>
  <div
    class="dialog-node"
    :class="{
      'dialog-node--selected': selected,
      'dialog-node--start': data.isStart,
      'dialog-node--error': data.hasErrors,
      'dialog-node--warning': data.hasWarnings && !data.hasErrors,
      'dialog-node--show-all': data.isShowAll
    }"
    :style="{
      width: data.width ? data.width + 'px' : undefined,
      height: data.height ? data.height + 'px' : undefined,
      '--tab-color': data.tabColor
    }"
  >
    <!-- Resize handle -->
    <NodeResizer
      :min-width="120"
      :min-height="50"
      :max-width="600"
      :max-height="400"
    />

    <!-- Input handle (top) -->
    <Handle
      type="target"
      :position="Position.Top"
      class="dialog-node__handle dialog-node__handle--input"
    />

    <!-- Node content -->
    <div class="dialog-node__header" @dblclick.stop="startEditSpeaker">
      <input
        v-if="editingField === 'speaker'"
        ref="speakerInputRef"
        v-model="editValue"
        class="dialog-node__speaker-input"
        @blur="commitEdit"
        @keydown.enter="commitEdit"
        @keydown.escape="cancelEdit"
      />
      <span v-else class="dialog-node__speaker">{{ speakerDisplay }}</span>
      <span v-if="data.isStart" class="dialog-node__badge dialog-node__badge--start">START</span>
      <span v-if="data.hasErrors" class="dialog-node__badge dialog-node__badge--error">!</span>
      <span v-else-if="data.hasWarnings" class="dialog-node__badge dialog-node__badge--warning">?</span>
    </div>

    <div class="dialog-node__text" :style="{ fontSize: fontSize + 'px' }" @dblclick.stop="startEditText">
      <textarea
        v-if="editingField === 'text'"
        ref="textInputRef"
        v-model="editValue"
        class="dialog-node__text-input"
        @blur="commitEdit"
        @keydown.escape="cancelEdit"
      ></textarea>
      <template v-else>{{ textPreview }}</template>
    </div>

    <!-- Choice indicators -->
    <div v-if="hasChoices" class="dialog-node__choices">
      <span class="dialog-node__choice-label">{{ choiceCount }} choice{{ choiceCount > 1 ? 's' : '' }}</span>
    </div>

    <!-- Output handle (bottom) - hidden if has choices -->
    <Handle
      v-if="!hasChoices"
      type="source"
      :position="Position.Bottom"
      class="dialog-node__handle dialog-node__handle--output"
    />

    <!-- Choice output handles (bottom, spread out) -->
    <Handle
      v-for="(_, index) in data.line.choices"
      :key="index"
      type="source"
      :position="Position.Bottom"
      :id="`choice-${index}`"
      class="dialog-node__handle dialog-node__handle--choice"
      :style="{ left: `${((index + 1) / (choiceCount + 1)) * 100}%` }"
    />
  </div>
</template>

<style scoped>
.dialog-node {
  background: #ffffff;
  border: 2px solid #ddd;
  border-radius: 8px;
  padding: 12px;
  min-width: 120px;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s;
  display: flex;
  flex-direction: column;
}

.dialog-node--selected {
  border-color: #3b82f6;
  border-width: 3px;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.4);
}

.dialog-node--start {
  border-color: #22c55e;
}

.dialog-node--start.dialog-node--selected {
  border-color: #22c55e;
  border-width: 3px;
  box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.4);
}

.dialog-node--error {
  border-color: #ef4444;
}

.dialog-node--warning {
  border-color: #f59e0b;
}

.dialog-node--show-all {
  border-color: var(--tab-color, #ddd);
  border-width: 3px;
}

.dialog-node--show-all.dialog-node--selected {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--tab-color, #3b82f6) 40%, transparent);
}

.dialog-node__header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.dialog-node__speaker {
  font-weight: 600;
  font-size: 12px;
  color: #374151;
}

.dialog-node__speaker-input {
  font-weight: 600;
  font-size: 12px;
  color: #374151;
  border: 1px solid #3b82f6;
  border-radius: 4px;
  padding: 2px 4px;
  background: #fff;
  outline: none;
  width: 100%;
  max-width: 120px;
}

.dialog-node__badge {
  font-size: 9px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 4px;
  text-transform: uppercase;
}

.dialog-node__badge--start {
  background: #dcfce7;
  color: #16a34a;
}

.dialog-node__badge--error {
  background: #fef2f2;
  color: #dc2626;
}

.dialog-node__badge--warning {
  background: #fef3c7;
  color: #d97706;
}

.dialog-node__text {
  color: #6b7280;
  line-height: 1.4;
  word-break: break-word;
  overflow: hidden;
  flex: 1;
}

.dialog-node__text-input {
  width: 100%;
  height: 100%;
  min-height: 40px;
  resize: none;
  border: 1px solid #3b82f6;
  border-radius: 4px;
  padding: 4px;
  font-family: inherit;
  font-size: inherit;
  line-height: 1.4;
  color: #374151;
  background: #fff;
  outline: none;
}

.dialog-node__choices {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid #e5e7eb;
}

.dialog-node__choice-label {
  font-size: 11px;
  color: #9ca3af;
  font-style: italic;
}

.dialog-node__handle {
  width: 12px;
  height: 12px;
  background: #3b82f6;
  border: 2px solid #ffffff;
  border-radius: 50%;
}

.dialog-node__handle--input {
  background: #6b7280;
}

.dialog-node__handle--output {
  background: #3b82f6;
}

.dialog-node__handle--choice {
  background: #8b5cf6;
  transform: translateX(-50%);
}

/* Hide all resize controls (handles and lines) */
:deep(.vue-flow__resize-control.handle),
:deep(.vue-flow__resize-control.line) {
  display: none !important;
}

/* Show only bottom-right corner handle */
:deep(.vue-flow__resize-control.handle.bottom.right) {
  display: block !important;
  width: 8px;
  height: 8px;
  background: #9ca3af;
  border: none;
  border-radius: 2px;
}

:deep(.vue-flow__resize-control.handle.bottom.right:hover) {
  background: #3b82f6;
}
</style>
