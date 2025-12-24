<script setup lang="ts">
/**
 * LineProperties Component
 *
 * Edit form for a selected dialog line.
 * Updates dialogStore in real-time as user types.
 */
import { computed, ref } from 'vue';
import { useDialogStore } from '@/stores/dialogStore';
import { useEditorStore } from '@/stores/editorStore';
import { useAssetStore } from '@/stores/assetStore';
import { createBackgroundCommand, createActorCommand, type BackgroundTransitionType } from '@/types';
import type { ActorPreviewState, ActorCommand } from '@/types';
import { useNodeAutoSize } from '@/composables/useNodeAutoSize';
import { useNodePositionRequest } from '@/composables/useNodePositionRequest';
import { useNodeNavigation } from '@/composables/useNodeNavigation';

const dialogStore = useDialogStore();
const editorStore = useEditorStore();
const assetStore = useAssetStore();
const { requestResize } = useNodeAutoSize();
const { requestChildPosition } = useNodePositionRequest();
const { requestNavigateToNode } = useNodeNavigation();

/** Get texture for an actor command */
function getActorTexture(cmd: ActorCommand): string {
  if (cmd.texture) return cmd.texture;
  const actorDef = dialogStore.actorRegistry.actors[cmd.id];
  return actorDef?.texture || '';
}

/** Get scale for an actor command */
function getActorScale(cmd: ActorCommand): number {
  if (cmd.scale !== undefined) return cmd.scale;
  const actorDef = dialogStore.actorRegistry.actors[cmd.id];
  return actorDef?.scale || 1.0;
}

/** Compute visible actors up to selected line index (same logic as PreviewCanvas) */
const visibleActors = computed(() => {
  const selectedLineId = editorStore.selection.lineId;
  if (!selectedLineId) return new Map<string, ActorPreviewState>();

  const lines = dialogStore.clip.lines;
  const selectedIndex = lines.findIndex(l => l.id === selectedLineId);
  if (selectedIndex < 0) return new Map<string, ActorPreviewState>();

  const result = new Map<string, ActorPreviewState>();

  for (let i = 0; i <= selectedIndex && i < lines.length; i++) {
    const currentLine = lines[i];
    if (!currentLine?.actors) continue;

    for (const cmd of currentLine.actors) {
      if (cmd.action === 'show') {
        result.set(cmd.id, {
          actorId: cmd.id,
          x: cmd.x,
          y: cmd.y,
          scale: getActorScale(cmd),
          opacity: 1.0,
          texture: getActorTexture(cmd),
          aboveDialog: cmd.aboveDialog ?? false
        });
      } else if (cmd.action === 'hide') {
        result.delete(cmd.id);
      } else if (cmd.action === 'move') {
        const existing = result.get(cmd.id);
        if (existing) {
          result.set(cmd.id, {
            ...existing,
            x: cmd.x,
            y: cmd.y,
            scale: cmd.scale !== undefined ? cmd.scale : existing.scale,
            texture: cmd.texture || existing.texture,
            aboveDialog: cmd.aboveDialog ?? existing.aboveDialog
          });
        }
      }
    }
  }

  return result;
});

/** Available background images */
const availableBackgrounds = computed(() => assetStore.backgroundImages);

/** Available actors from registry (flattened from groups) */
const availableActors = computed(() => dialogStore.availableActorIds);

/** The currently selected line */
const line = computed(() => editorStore.selectedLine);

/** All lines for the "next" dropdown */
const allLines = computed(() => dialogStore.clip.lines);

/** Current line index (1-indexed) */
const currentLineIndex = computed(() => {
  if (!line.value) return 0;
  const index = allLines.value.findIndex(l => l.id === line.value!.id);
  return index >= 0 ? index + 1 : 0;
});

/** Current node's tab ID */
const currentNodeTab = computed(() => {
  if (!line.value) return '';
  return editorStore.getNodeTab(line.value.id);
});

/** Current node's tab name */
const currentNodeTabName = computed(() => {
  const tabId = currentNodeTab.value;
  if (!tabId) return '';
  const tab = editorStore.sortedTabs.find(t => t.id === tabId);
  return tab?.name ?? '';
});

/** Update node's tab assignment */
function updateNodeTab(event: Event) {
  const tabId = (event.target as HTMLSelectElement).value;
  if (line.value) {
    editorStore.assignNodeToTab(line.value.id, tabId);
  }
}

/** Line selector input value */
const lineInputValue = ref<number | ''>('');

/** Go to line by input value */
function goToLine() {
  if (typeof lineInputValue.value === 'number' && lineInputValue.value > 0) {
    const targetLine = dialogStore.clip.lines[lineInputValue.value - 1];
    if (targetLine) {
      editorStore.selectLineByIndex(lineInputValue.value);
      requestNavigateToNode(targetLine.id);
    }
    lineInputValue.value = '';
  }
}

/** Go to line by dropdown selection */
function goToLineByDropdown(event: Event) {
  const id = (event.target as HTMLSelectElement).value;
  if (id) {
    editorStore.selectLine(id);
    requestNavigateToNode(id);
  }
}

/** Update speaker */
function updateSpeaker(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (line.value) {
    dialogStore.updateLine(line.value.id, { speaker: value });
  }
}

/** Update text */
function updateText(event: Event) {
  const value = (event.target as HTMLTextAreaElement).value;
  if (line.value) {
    dialogStore.updateLine(line.value.id, { text: value });
    requestResize(line.value.id);
  }
}

/** Update next line */
function updateNext(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  if (line.value) {
    dialogStore.updateLine(line.value.id, {
      nextId: value === '' ? null : value
    });
  }
}

/** Add a new line and automatically connect it as next */
function addNextLine() {
  if (!line.value) return;

  // Create new line after current
  const newLine = dialogStore.addLine(line.value.id);

  // Request position relative to parent (prevents overlap with orphaned nodes)
  requestChildPosition(line.value.id, newLine.id);

  // Connect current line to new line
  dialogStore.updateLine(line.value.id, { nextId: newLine.id });

  // Select the new line
  editorStore.selectLine(newLine.id);
}

/** Get display text for a line in dropdown */
function getLineLabel(l: typeof allLines.value[0], index: number): string {
  const speaker = l.speaker || 'Narrator';
  const text = l.text.substring(0, 30) || '(empty)';
  return `${index + 1}: ${speaker} - ${text}${l.text.length > 30 ? '...' : ''}`;
}

/** Add a choice to this line */
function addChoice() {
  if (line.value) {
    // Create a new line for the choice to target
    const targetLine = dialogStore.addLine(line.value.id);
    // Request position relative to parent (prevents overlap with orphaned nodes)
    requestChildPosition(line.value.id, targetLine.id);
    dialogStore.addChoice(line.value.id, 'New Choice', targetLine.id);
  }
}

/** Update choice text */
function updateChoiceText(index: number, event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (line.value?.choices && line.value?.choiceTargetIds) {
    dialogStore.updateChoice(
      line.value.id,
      index,
      value,
      line.value.choiceTargetIds[index] ?? ''
    );
  }
}

/** Update choice target */
function updateChoiceTarget(index: number, event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  if (line.value?.choices) {
    dialogStore.updateChoice(
      line.value.id,
      index,
      line.value.choices[index] ?? '',
      value
    );
  }
}

/** Remove a choice */
function removeChoice(index: number) {
  if (line.value) {
    dialogStore.removeChoice(line.value.id, index);
  }
}

// ============================================
// Background
// ============================================

/** Whether this line has a background set */
const hasBackground = computed(() => !!line.value?.background);

/** Set or update background image */
function updateBackgroundImage(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  if (!line.value) return;

  if (value === '') {
    // Clear background
    dialogStore.updateLine(line.value.id, { background: undefined });
  } else {
    // Create or update background
    const existing = line.value.background;
    dialogStore.updateLine(line.value.id, {
      background: createBackgroundCommand(value, {
        transition: existing?.transition ?? 'fade',
        duration: existing?.duration ?? 0.5
      })
    });
  }
}

/** Update background transition type */
function updateBackgroundTransition(event: Event) {
  const value = (event.target as HTMLSelectElement).value as BackgroundTransitionType;
  if (!line.value?.background) return;

  dialogStore.updateLine(line.value.id, {
    background: {
      ...line.value.background,
      transition: value
    }
  });
}

/** Update background transition duration */
function updateBackgroundDuration(event: Event) {
  const value = parseFloat((event.target as HTMLInputElement).value) || 0.5;
  if (!line.value?.background) return;

  dialogStore.updateLine(line.value.id, {
    background: {
      ...line.value.background,
      duration: value
    }
  });
}

/** Clear background */
function clearBackground() {
  if (line.value) {
    dialogStore.updateLine(line.value.id, { background: undefined });
  }
}

// ============================================
// Actors
// ============================================

/** Add an actor to this line */
function addActor() {
  if (!line.value) return;

  // Pick the first available actor, or use a placeholder ID
  const actorId = availableActors.value[0] || 'actor';
  const command = createActorCommand(actorId);
  dialogStore.addActorCommand(line.value.id, command);
}

/** Remove an actor from this line */
function removeActor(index: number) {
  if (line.value) {
    dialogStore.removeActorCommand(line.value.id, index);
    // If we had this actor selected, clear the actor selection
    if (editorStore.selection.actorIndex === index) {
      editorStore.selectLine(line.value.id);
    }
  }
}

/** Actor list item for unified display */
interface ActorListItem {
  actorId: string;
  isInherited: boolean;
  lineActorIndex: number | null;
}

/** Combined list of line actors and inherited actors */
const combinedActorList = computed((): ActorListItem[] => {
  if (!line.value) return [];

  const items: ActorListItem[] = [];
  const lineActorIds = new Set<string>();

  // First, add actors from line.actors
  if (line.value.actors) {
    line.value.actors.forEach((cmd, index) => {
      lineActorIds.add(cmd.id);
      items.push({
        actorId: cmd.id,
        isInherited: false,
        lineActorIndex: index
      });
    });
  }

  // Then, add inherited actors from visibleActors
  for (const [actorId] of visibleActors.value) {
    if (!lineActorIds.has(actorId)) {
      items.push({
        actorId,
        isInherited: true,
        lineActorIndex: null
      });
    }
  }

  return items;
});

/** Select an actor item (inherited or line actor) */
function selectActorItem(item: ActorListItem) {
  if (!line.value) return;

  if (item.isInherited) {
    editorStore.selectInheritedActor(line.value.id, item.actorId);
  } else if (item.lineActorIndex !== null) {
    editorStore.selectActor(line.value.id, item.lineActorIndex);
  }
}

/** Check if actor item is selected */
function isActorItemSelected(item: ActorListItem): boolean {
  if (item.isInherited) {
    return editorStore.selection.type === 'inherited-actor'
      && editorStore.selection.inheritedActorId === item.actorId;
  }
  return editorStore.selection.actorIndex === item.lineActorIndex;
}

/** Get display label for actor list item */
function getActorItemLabel(item: ActorListItem): string {
  if (!item.isInherited && line.value?.actors && item.lineActorIndex !== null) {
    const cmd = line.value.actors[item.lineActorIndex];
    if (cmd) {
      return `${cmd.id} (${cmd.action} @ ${cmd.x.toFixed(2)}, ${cmd.y.toFixed(2)})`;
    }
  }
  const previewState = visibleActors.value.get(item.actorId);
  if (previewState) {
    return `${item.actorId} (@ ${previewState.x.toFixed(2)}, ${previewState.y.toFixed(2)})`;
  }
  return item.actorId;
}

// ============================================
// Validation
// ============================================

/** Whether text field is empty (validation error) */
const isTextEmpty = computed(() => {
  return line.value && !line.value.text.trim();
});

/** Whether any choice has empty text */
const emptyChoiceIndices = computed(() => {
  if (!line.value?.choices) return [];
  return line.value.choices
    .map((text, index) => (!text.trim() ? index : -1))
    .filter(i => i >= 0);
});

/** Whether any choice target is missing */
const missingTargetIndices = computed(() => {
  if (!line.value?.choices || !line.value?.choiceTargetIds) return [];
  return line.value.choiceTargetIds
    .map((targetId, index) => (!targetId ? index : -1))
    .filter(i => i >= 0);
});
</script>

<template>
  <div v-if="line" class="line-properties">
    <!-- Line Header -->
    <div class="line-header">
      <span class="line-header__label">Line: {{ currentLineIndex }}</span>
      <span v-if="currentNodeTabName" class="line-header__tab">| On Tab: {{ currentNodeTabName }}</span>
    </div>

    <!-- Tab Assignment -->
    <div class="field">
      <label class="field__label">Tab</label>
      <select
        class="field__select"
        :value="currentNodeTab"
        @change="updateNodeTab"
      >
        <option
          v-for="tab in editorStore.sortedTabs"
          :key="tab.id"
          :value="tab.id"
        >
          {{ tab.name }}
        </option>
      </select>
    </div>

    <!-- Speaker -->
    <div class="field">
      <label class="field__label">Speaker</label>
      <input
        type="text"
        class="field__input"
        :value="line.speaker"
        placeholder="Narrator"
        @input="updateSpeaker"
      />
    </div>

    <!-- Text -->
    <div class="field">
      <label class="field__label">Text</label>
      <textarea
        class="field__textarea"
        :class="{ 'field__textarea--error': isTextEmpty }"
        :value="line.text"
        placeholder="Enter dialog text..."
        rows="4"
        @input="updateText"
      ></textarea>
      <span v-if="isTextEmpty" class="field__error">Text cannot be empty</span>
    </div>

    <!-- Background -->
    <div class="field">
      <div class="field__header">
        <label class="field__label">Background</label>
        <button
          v-if="hasBackground"
          class="field__clear-btn"
          @click="clearBackground"
        >
          Clear
        </button>
      </div>

      <select
        class="field__select"
        :value="line.background?.image ?? ''"
        @change="updateBackgroundImage"
      >
        <option value="">(None)</option>
        <option
          v-for="bg in availableBackgrounds"
          :key="bg.filename"
          :value="bg.filename"
        >
          {{ bg.filename }}
        </option>
      </select>

      <!-- Transition settings (only show if background is set) -->
      <div v-if="hasBackground" class="background-settings">
        <div class="background-settings__row">
          <label class="background-settings__label">Transition</label>
          <select
            class="background-settings__select"
            :value="line.background?.transition ?? 'fade'"
            @change="updateBackgroundTransition"
          >
            <option value="fade">Fade</option>
            <option value="instant">Instant</option>
          </select>
        </div>
        <div class="background-settings__row">
          <label class="background-settings__label">Duration</label>
          <input
            type="number"
            class="background-settings__input"
            :value="line.background?.duration ?? 0.5"
            min="0"
            max="5"
            step="0.1"
            @input="updateBackgroundDuration"
          />
          <span class="background-settings__unit">sec</span>
        </div>
      </div>

      <p v-if="availableBackgrounds.length === 0" class="field__hint">
        Add backgrounds in Assets panel
      </p>
    </div>

    <!-- Actors -->
    <div class="field">
      <div class="field__header">
        <label class="field__label">Actors</label>
        <button
          v-if="availableActors.length > 0"
          class="field__add-btn"
          @click="addActor"
        >+ Add</button>
      </div>

      <!-- No actors registered - show message -->
      <div v-if="availableActors.length === 0" class="empty-actors-message">
        <p>No actors registered.</p>
        <p class="hint">Add actors in the Scene Actors panel</p>
      </div>

      <!-- Has registered actors -->
      <template v-else>
        <div v-if="combinedActorList.length > 0" class="actors-list">
          <div
            v-for="item in combinedActorList"
            :key="item.actorId"
            class="actor-item"
            :class="{ 'actor-item--selected': isActorItemSelected(item) }"
            @click="selectActorItem(item)"
          >
            <span class="actor-item__label">{{ getActorItemLabel(item) }}</span>
            <button
              v-if="!item.isInherited"
              class="actor-item__remove"
              @click.stop="removeActor(item.lineActorIndex!)"
              title="Remove actor"
            >×</button>
          </div>
        </div>
        <p v-else class="field__hint">No actors on this line.</p>
      </template>
    </div>

    <!-- Next Line (only show if no choices) -->
    <div v-if="!line.choices?.length" class="field">
      <div class="field__header">
        <label class="field__label">Next Line</label>
        <button class="field__add-btn" @click="addNextLine">+ New</button>
      </div>
      <select
        class="field__select"
        :value="line.nextId ?? ''"
        @change="updateNext"
      >
        <option value="">(End of dialog)</option>
        <option
          v-for="(l, index) in allLines"
          :key="l.id"
          :value="l.id"
          :disabled="l.id === line.id"
        >
          {{ getLineLabel(l, index) }}
        </option>
      </select>
    </div>

    <!-- Choices -->
    <div class="field">
      <div class="field__header">
        <label class="field__label">Choices</label>
        <button class="field__add-btn" @click="addChoice">+ Add</button>
      </div>

      <div v-if="line.choices?.length" class="choices-list">
        <div
          v-for="(choice, index) in line.choices"
          :key="index"
          class="choice-item"
        >
          <div class="choice-item__inputs">
            <input
              type="text"
              class="choice-item__text"
              :class="{ 'choice-item__text--error': emptyChoiceIndices.includes(index) }"
              :value="choice"
              placeholder="Choice text..."
              @input="updateChoiceText(index, $event)"
            />
            <select
              class="choice-item__target"
              :class="{ 'choice-item__target--error': missingTargetIndices.includes(index) }"
              :value="line.choiceTargetIds?.[index] ?? ''"
              @change="updateChoiceTarget(index, $event)"
            >
              <option value="">(Select target)</option>
              <option
                v-for="(l, lIndex) in allLines"
                :key="l.id"
                :value="l.id"
              >
                {{ getLineLabel(l, lIndex) }}
              </option>
            </select>
            <button class="choice-item__remove" @click="removeChoice(index)">×</button>
          </div>
          <span v-if="emptyChoiceIndices.includes(index)" class="choice-item__error">Choice text required</span>
          <span v-else-if="missingTargetIndices.includes(index)" class="choice-item__error">Target required</span>
        </div>
      </div>
      <p v-else class="field__hint">No choices. Line will use "Next Line" flow.</p>
    </div>

    <!-- Line ID (read-only, for debugging) -->
    <div class="field field--readonly">
      <label class="field__label">Line ID</label>
      <code class="field__code">{{ line.id }}</code>
    </div>

    <!-- Line Selector -->
    <div class="line-selector">
      <label class="line-selector__label">Go to Line</label>
      <div class="line-selector__controls">
        <div class="line-selector__row">
          <input
            type="number"
            class="line-selector__input"
            v-model.number="lineInputValue"
            :min="1"
            :max="allLines.length"
            placeholder="#"
            @keyup.enter="goToLine"
          />
          <button class="line-selector__btn" @click="goToLine">Go to</button>
        </div>
        <select class="line-selector__dropdown" @change="goToLineByDropdown">
          <option value="">Browse...</option>
          <option v-for="(l, index) in allLines" :key="l.id" :value="l.id">
            {{ getLineLabel(l, index) }}
          </option>
        </select>
      </div>
    </div>
  </div>

  <div v-else class="line-properties line-properties--empty">
    <p>Select a line to edit its properties</p>
  </div>
</template>

<style scoped>
.line-properties {
  padding: 12px;
}

.line-properties--empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #666;
  font-style: italic;
}

.field {
  margin-bottom: 16px;
}

.field--readonly {
  opacity: 0.7;
}

.field__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.field__label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  color: #888;
  margin-bottom: 6px;
}

.field__header .field__label {
  margin-bottom: 0;
}

.field__input,
.field__textarea,
.field__select {
  width: 100%;
  padding: 8px 10px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #eee;
  font-size: 13px;
  font-family: inherit;
}

.field__input:focus,
.field__textarea:focus,
.field__select:focus {
  outline: none;
  border-color: #3b82f6;
}

.field__textarea {
  resize: vertical;
  min-height: 80px;
}

.field__textarea--error {
  border-color: #ef4444 !important;
}

.field__error {
  display: block;
  color: #ef4444;
  font-size: 11px;
  margin-top: 4px;
}

.field__select {
  cursor: pointer;
}

.field__hint {
  font-size: 12px;
  color: #666;
  font-style: italic;
  margin: 0;
}

.field__add-btn {
  padding: 4px 8px;
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 4px;
  font-size: 11px;
  cursor: pointer;
}

.field__add-btn:hover {
  background: #2563eb;
}

.field__clear-btn {
  padding: 4px 8px;
  background: #6b7280;
  color: white;
  border: none;
  border-radius: 4px;
  font-size: 11px;
  cursor: pointer;
}

.field__clear-btn:hover {
  background: #4b5563;
}

.background-settings {
  margin-top: 8px;
  padding: 8px;
  background: #252525;
  border-radius: 4px;
}

.background-settings__row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.background-settings__row:last-child {
  margin-bottom: 0;
}

.background-settings__label {
  font-size: 11px;
  color: #888;
  width: 70px;
  flex-shrink: 0;
}

.background-settings__select {
  flex: 1;
  padding: 4px 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #eee;
  font-size: 12px;
  cursor: pointer;
}

.background-settings__input {
  width: 60px;
  padding: 4px 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #eee;
  font-size: 12px;
  text-align: right;
}

.background-settings__unit {
  font-size: 11px;
  color: #666;
}

.field__code {
  display: block;
  padding: 6px 8px;
  background: #2d2d2d;
  border-radius: 4px;
  font-size: 10px;
  color: #888;
  word-break: break-all;
}

.choices-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.choice-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.choice-item__inputs {
  display: flex;
  gap: 6px;
  align-items: center;
}

.choice-item__text {
  flex: 1;
  padding: 6px 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #eee;
  font-size: 12px;
}

.choice-item__text--error {
  border-color: #ef4444;
}

.choice-item__target {
  width: 140px;
  padding: 6px 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #eee;
  font-size: 11px;
  cursor: pointer;
}

.choice-item__target--error {
  border-color: #ef4444;
}

.choice-item__remove {
  width: 24px;
  height: 24px;
  padding: 0;
  background: #dc2626;
  color: white;
  border: none;
  border-radius: 4px;
  font-size: 16px;
  cursor: pointer;
  line-height: 1;
}

.choice-item__remove:hover {
  background: #b91c1c;
}

.choice-item__error {
  color: #ef4444;
  font-size: 11px;
  padding-left: 2px;
}

/* Actor list styles */
.actors-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.actor-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  cursor: pointer;
  transition: border-color 0.15s, background-color 0.15s;
}

.actor-item:hover {
  background: #353535;
  border-color: #555;
}

.actor-item--selected {
  border-color: #3b82f6;
  background: #1e3a5f;
}

.actor-item__label {
  font-size: 12px;
  color: #ddd;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.actor-item__remove {
  width: 20px;
  height: 20px;
  padding: 0;
  background: #dc2626;
  color: white;
  border: none;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
  line-height: 1;
  flex-shrink: 0;
  margin-left: 8px;
}

.actor-item__remove:hover {
  background: #b91c1c;
}

/* Empty actors message */
.empty-actors-message {
  padding: 12px;
  background: #252525;
  border: 1px dashed #444;
  border-radius: 4px;
  text-align: center;
}

.empty-actors-message p {
  color: #888;
  font-size: 12px;
  margin: 0 0 4px;
}

.empty-actors-message .hint {
  color: #666;
  font-size: 11px;
}

/* Line header */
.line-header {
  padding: 8px 0;
  border-bottom: 1px solid #444;
  margin-bottom: 12px;
}

.line-header__label {
  font-weight: 600;
  color: #eee;
}

.line-header__tab {
  color: #888;
  font-weight: 400;
  margin-left: 8px;
}

/* Line selector */
.line-selector {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid #444;
}

.line-selector__label {
  display: block;
  font-size: 12px;
  color: #888;
  margin-bottom: 6px;
}

.line-selector__controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.line-selector__row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.line-selector__input {
  flex: 1;
  padding: 6px 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #eee;
  font-size: 12px;
}

.line-selector__dropdown {
  flex: 1;
  min-width: 0;
  padding: 6px 8px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #eee;
  font-size: 12px;
  cursor: pointer;
}

.line-selector__btn {
  padding: 6px 12px;
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
}

.line-selector__btn:hover {
  background: #2563eb;
}
</style>
