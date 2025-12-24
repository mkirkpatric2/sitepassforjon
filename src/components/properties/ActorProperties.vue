<script setup lang="ts">
/**
 * ActorProperties Component
 *
 * Edit form for a selected actor command.
 * Updates dialogStore in real-time as user edits.
 */
import { computed } from 'vue';
import { useDialogStore } from '@/stores/dialogStore';
import { useEditorStore } from '@/stores/editorStore';
import { useAssetStore } from '@/stores/assetStore';
import type { ActorAction, TransitionType, ActorCommand, AnimationType, AnimationCommand, ActorPreviewState } from '@/types';
import { createAnimationCommand, createActorCommand } from '@/types';

const dialogStore = useDialogStore();
const editorStore = useEditorStore();
const assetStore = useAssetStore();

/** Remove file extension from filename */
function removeExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '');
}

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

/** Compute visible actors up to selected line (same logic as PreviewCanvas) */
function computeVisibleActors(): Map<string, ActorPreviewState> {
  const selectedLineId = editorStore.selection.lineId;
  if (!selectedLineId) return new Map();

  const lines = dialogStore.clip.lines;
  const selectedIndex = lines.findIndex(l => l.id === selectedLineId);
  if (selectedIndex < 0) return new Map();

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
}

/** Is viewing an inherited actor (read-only mode) */
const isInheritedMode = computed(() =>
  editorStore.selection.type === 'inherited-actor'
);

/** Inherited actor ID (if in inherited mode) */
const inheritedActorId = computed(() =>
  editorStore.selection.inheritedActorId
);

/** Inherited actor's current preview state */
const inheritedActorState = computed((): ActorPreviewState | null => {
  if (!isInheritedMode.value || !inheritedActorId.value) return null;
  const visibleActors = computeVisibleActors();
  return visibleActors.get(inheritedActorId.value) ?? null;
});

/** Add a command for the inherited actor on the current line */
function addCommandForInheritedActor() {
  const lineIdVal = editorStore.selection.lineId;
  const actorIdVal = inheritedActorId.value;
  const state = inheritedActorState.value;

  if (!lineIdVal || !actorIdVal) return;

  const command = createActorCommand(actorIdVal, {
    action: 'show',
    x: state?.x ?? 0.5,
    y: state?.y ?? 0.5,
    scale: state?.scale,
    texture: state?.texture,
    aboveDialog: state?.aboveDialog,
    transition: 'slide',
    duration: 0.3
  });

  dialogStore.addActorCommand(lineIdVal, command);

  const line = dialogStore.getLineById(lineIdVal);
  if (line?.actors) {
    const newIndex = line.actors.length - 1;
    editorStore.selectActor(lineIdVal, newIndex);
  }
}

/** Actor entry type for dropdown */
interface ActorEntry {
  name: string;
  isFolder: boolean;
}

/** Available actor entries: folders + root textures */
const availableActorEntries = computed((): ActorEntry[] => {
  const entries: ActorEntry[] = [];
  // Add folders
  const folders = assetStore.getFolders('actor');
  for (const folder of folders) {
    entries.push({ name: folder, isFolder: true });
  }
  // Add root textures (no folder)
  const rootAssets = assetStore.getAssetsInFolder('actor', undefined);
  for (const asset of rootAssets) {
    entries.push({ name: removeExtension(asset.filename), isFolder: false });
  }
  return entries.sort((a, b) => {
    if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
});

/** Available actor textures (for texture override dropdown) */
// const availableTextures = computed(() => assetStore.actorTextures);

/** The currently selected actor command */
const actor = computed(() => editorStore.selectedActorCommand);

/** Find which folder or root texture contains the current actor.id */
const selectedActorEntry = computed((): ActorEntry | null => {
  if (!actor.value) return null;
  const id = actor.value.id;
  // Check folders for a texture matching this id
  const folders = assetStore.getFolders('actor');
  for (const folder of folders) {
    const assets = assetStore.getAssetsInFolder('actor', folder);
    for (const asset of assets) {
      if (removeExtension(asset.filename) === id) {
        return { name: folder, isFolder: true };
      }
    }
  }
  // Check root textures
  const rootAssets = assetStore.getAssetsInFolder('actor', undefined);
  for (const asset of rootAssets) {
    if (removeExtension(asset.filename) === id) {
      return { name: removeExtension(asset.filename), isFolder: false };
    }
  }
  return null;
});

/** Get texture names (without extension) from selected folder */
const folderTextures = computed((): string[] => {
  if (!selectedActorEntry.value?.isFolder) return [];
  const assets = assetStore.getAssetsInFolder('actor', selectedActorEntry.value.name);
  return assets.map(a => removeExtension(a.filename)).sort();
});

/** Selected texture (actor.id) */
const selectedTexture = computed(() => {
  if (!actor.value) return '';
  return actor.value.id;
});

/** The line ID that contains this actor */
const lineId = computed(() => editorStore.selection.lineId);

/** The actor index within the line */
const actorIndex = computed(() => editorStore.selection.actorIndex);

/** Update an actor command property */
function updateActor(updates: Partial<ActorCommand>): void {
  if (lineId.value && actorIndex.value !== null) {
    dialogStore.updateActorCommand(lineId.value, actorIndex.value, updates);
  }
}

/** Update actor entry selection (folder or root texture) */
function updateActorEntry(event: Event) {
  const selectedName = (event.target as HTMLSelectElement).value;
  const entry = availableActorEntries.value.find(e => e.name === selectedName);
  if (!entry) return;

  if (entry.isFolder) {
    // Folder selected - use first texture in folder
    const assets = assetStore.getAssetsInFolder('actor', entry.name);
    const firstAsset = assets[0];
    if (firstAsset) {
      updateActor({ id: removeExtension(firstAsset.filename) });
    }
  } else {
    // Root texture selected - use texture name directly
    updateActor({ id: entry.name });
  }
}

/** Update texture selection within folder */
function updateActorTexture(event: Event) {
  const textureName = (event.target as HTMLSelectElement).value;
  updateActor({ id: textureName });
}

/** Update action */
function updateAction(event: Event) {
  const value = (event.target as HTMLSelectElement).value as ActorAction;
  updateActor({ action: value });
}

/** Update X position */
function updateX(event: Event) {
  const value = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(value)) {
    updateActor({ x: Math.max(0, Math.min(1, value)) });
  }
}

/** Update Y position */
function updateY(event: Event) {
  const value = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(value)) {
    updateActor({ y: Math.max(0, Math.min(1, value)) });
  }
}

/** Update transition type */
function updateTransition(event: Event) {
  const value = (event.target as HTMLSelectElement).value as TransitionType;
  updateActor({ transition: value });
}

/** Update duration */
function updateDuration(event: Event) {
  const value = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(value)) {
    updateActor({ duration: Math.max(0, value) });
  }
}

/** Set scale to default 1 on focus if empty */
function handleScaleFocus(event: Event) {
  const input = event.target as HTMLInputElement;
  if (input.value === '') {
    updateActor({ scale: 1 });
  }
}

/** Update scale */
function updateScale(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (value === '' || value === undefined) {
    updateActor({ scale: undefined });
  } else {
    const num = parseFloat(value);
    if (!isNaN(num) && num > 0) {
      updateActor({ scale: num });
    }
  }
}

/** Update texture override */
// function updateTexture(event: Event) {
//   const value = (event.target as HTMLSelectElement).value;
//   updateActor({ texture: value || undefined });
// }

/** Update aboveDialog flag */
function updateAboveDialog(event: Event) {
  const value = (event.target as HTMLInputElement).checked;
  updateActor({ aboveDialog: value || undefined });
}

/** Go back to line properties */
function backToLine() {
  if (lineId.value) {
    editorStore.selectLine(lineId.value);
  }
}

/** Update animation type */
function updateAnimationType(event: Event) {
  const type = (event.target as HTMLSelectElement).value as AnimationType;
  if (type === 'none') {
    updateActor({ animation: undefined });
  } else {
    updateActor({ animation: createAnimationCommand(type) });
  }
}

/** Update a single animation property */
function updateAnimationProp(prop: keyof AnimationCommand, value: unknown): void {
  if (!actor.value?.animation) return;
  updateActor({ animation: { ...actor.value.animation, [prop]: value } });
}

/** Update animation blocking */
function updateAnimationBlocking(event: Event) {
  updateAnimationProp('blocking', (event.target as HTMLInputElement).checked);
}

/** Update animation duration */
function updateAnimationDuration(event: Event) {
  const val = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(val)) updateAnimationProp('duration', Math.max(0.1, Math.min(2, val)));
}

/** Update animation degrees (shake/wiggle) */
function updateAnimationDegrees(event: Event) {
  const val = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(val)) updateAnimationProp('degrees', Math.max(1, Math.min(45, val)));
}

/** Update animation oscillations (shake/wiggle) */
function updateAnimationOscillations(event: Event) {
  const val = parseInt((event.target as HTMLInputElement).value, 10);
  if (!isNaN(val)) updateAnimationProp('oscillations', Math.max(1, Math.min(10, val)));
}

/** Update animation angle (rotate) */
function updateAnimationAngle(event: Event) {
  const val = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(val)) updateAnimationProp('angle', Math.max(-360, Math.min(360, val)));
}

/** Update animation pivot X (rotate) */
function updateAnimationPivotX(event: Event) {
  const val = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(val) && actor.value?.animation) {
    const pivot = actor.value.animation.pivot ?? [0.5, 0.5];
    updateAnimationProp('pivot', [Math.max(0, Math.min(1, val)), pivot[1]]);
  }
}

/** Update animation pivot Y (rotate) */
function updateAnimationPivotY(event: Event) {
  const val = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(val) && actor.value?.animation) {
    const pivot = actor.value.animation.pivot ?? [0.5, 0.5];
    updateAnimationProp('pivot', [pivot[0], Math.max(0, Math.min(1, val))]);
  }
}

/** Convert RGB/RGBA array [0-1] to hex color string (uses first 3 elements) */
function rgbToHex(rgb: [number, number, number] | [number, number, number, number]): string {
  const r = Math.round(rgb[0] * 255);
  const g = Math.round(rgb[1] * 255);
  const b = Math.round(rgb[2] * 255);
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

/** Get alpha (blend strength) from color array, defaulting to 1.0 */
function getColorAlpha(color?: [number, number, number] | [number, number, number, number]): number {
  if (!color) return 1.0;
  return color.length === 4 ? color[3] : 1.0;
}

/** Update animation color (colorOverlay) - preserves existing alpha */
function updateAnimationColor(event: Event) {
  const hex = (event.target as HTMLInputElement).value;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const existingAlpha = getColorAlpha(actor.value?.animation?.color);
  updateAnimationProp('color', [r, g, b, existingAlpha] as [number, number, number, number]);
}

/** Update animation alpha/blend strength (colorOverlay) - value 0-1 */
function updateAnimationAlpha(event: Event) {
  const val = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(val) && actor.value?.animation?.color) {
    const color = actor.value.animation.color;
    updateAnimationProp('color', [color[0], color[1], color[2], Math.max(0, Math.min(1, val))] as [number, number, number, number]);
  }
}

/** Update animation alpha from percentage input (colorOverlay) - value 0-100 */
function updateAnimationAlphaPercent(event: Event) {
  const val = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(val) && actor.value?.animation?.color) {
    const color = actor.value.animation.color;
    const alpha = Math.max(0, Math.min(1, val / 100));
    updateAnimationProp('color', [color[0], color[1], color[2], alpha] as [number, number, number, number]);
  }
}

/** Update animation persist flag (colorOverlay) */
function updateAnimationPersist(event: Event) {
  updateAnimationProp('persist', (event.target as HTMLInputElement).checked);
}

/** Update slam scale (slam) */
function updateAnimationSlamScale(event: Event) {
  const val = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(val)) updateAnimationProp('slamScale', Math.max(1.1, Math.min(2, val)));
}

/** Update slam grow ratio (slam) */
function updateAnimationGrowRatio(event: Event) {
  const val = parseFloat((event.target as HTMLInputElement).value);
  if (!isNaN(val)) updateAnimationProp('growRatio', Math.max(0.1, Math.min(0.9, val)));
}

/** Trigger preview animation playback */
function previewAnimation() {
  if (actor.value?.animation && actor.value.animation.type !== 'none') {
    editorStore.triggerEffectAnimation(actor.value.id, actor.value.animation);
  }
}
</script>

<template>
  <!-- Inherited Actor View (Read-Only) -->
  <div v-if="isInheritedMode && inheritedActorState" class="actor-properties">
    <div class="actor-properties__header">
      <button class="back-btn" @click="backToLine">&larr; Back to Line</button>
      <span class="actor-properties__title">Inherited Actor</span>
    </div>

    <div class="inherited-notice">
      <p>This actor is visible from a previous line.</p>
      <p class="inherited-notice__hint">Add a command to modify this actor on the current line.</p>
    </div>

    <div class="field field--readonly">
      <label class="field__label">Actor ID</label>
      <code class="field__code">{{ inheritedActorId }}</code>
    </div>

    <div class="field field--readonly">
      <label class="field__label">Current Position</label>
      <code class="field__code">
        X: {{ inheritedActorState.x.toFixed(2) }}, Y: {{ inheritedActorState.y.toFixed(2) }}
      </code>
    </div>

    <div class="field field--readonly">
      <label class="field__label">Current Scale</label>
      <code class="field__code">{{ inheritedActorState.scale.toFixed(2) }}</code>
    </div>

    <div class="field field--readonly">
      <label class="field__label">Current Texture</label>
      <code class="field__code">{{ inheritedActorState.texture }}</code>
    </div>

    <button class="add-command-btn" @click="addCommandForInheritedActor">
      + Add Command for This Actor
    </button>
  </div>

  <!-- Regular Actor Command Editor -->
  <div v-else-if="actor" class="actor-properties">
    <!-- Back button -->
    <div class="actor-properties__header">
      <button class="back-btn" @click="backToLine">&larr; Back to Line</button>
      <span class="actor-properties__title">Actor Command</span>
    </div>

    <!-- Actor (folder or root texture) -->
    <div class="field">
      <label class="field__label">Actor</label>
      <select
        class="field__select"
        :value="selectedActorEntry?.name ?? ''"
        @change="updateActorEntry"
      >
        <option v-if="selectedActorEntry && !availableActorEntries.some(e => e.name === selectedActorEntry?.name)" :value="selectedActorEntry?.name">
          {{ selectedActorEntry?.name }} (not found)
        </option>
        <option
          v-for="entry in availableActorEntries"
          :key="entry.name"
          :value="entry.name"
        >
          {{ entry.name }}{{ entry.isFolder ? ' (folder)' : '' }}
        </option>
      </select>
      <p v-if="availableActorEntries.length === 0" class="field__hint">
        No actor textures found. Add textures in Assets panel.
      </p>
    </div>

    <!-- Texture (only for folders with multiple textures) -->
    <div v-if="selectedActorEntry?.isFolder && folderTextures.length > 0" class="field">
      <label class="field__label">Texture</label>
      <select
        class="field__select"
        :value="selectedTexture"
        @change="updateActorTexture"
      >
        <option
          v-for="tex in folderTextures"
          :key="tex"
          :value="tex"
        >
          {{ tex }}
        </option>
      </select>
    </div>

    <!-- Action -->
    <div class="field">
      <label class="field__label">Action</label>
      <select
        class="field__select"
        :value="actor.action"
        @change="updateAction"
      >
        <option value="show">Show</option>
        <option value="hide">Hide</option>
        <option value="move">Move</option>
      </select>
    </div>

    <!-- Position (only for show/move) -->
    <div v-if="actor.action !== 'hide'" class="field">
      <label class="field__label">Position</label>
      <div class="position-grid">
        <div class="position-row">
          <label class="position-label">X</label>
          <input
            type="range"
            class="position-slider"
            :value="actor.x"
            min="0"
            max="1"
            step="0.01"
            @input="updateX"
          />
          <input
            type="number"
            class="position-input"
            :value="actor.x.toFixed(2)"
            min="0"
            max="1"
            step="0.01"
            @input="updateX"
          />
        </div>
        <div class="position-row">
          <label class="position-label">Y</label>
          <input
            type="range"
            class="position-slider"
            :value="actor.y"
            min="0"
            max="1"
            step="0.01"
            @input="updateY"
          />
          <input
            type="number"
            class="position-input"
            :value="actor.y.toFixed(2)"
            min="0"
            max="1"
            step="0.01"
            @input="updateY"
          />
        </div>
      </div>
      <p class="field__hint">
        0 = left/top, 1 = right/bottom
      </p>
    </div>

    <!-- Transition -->
    <div class="field">
      <label class="field__label">Transition</label>
      <select
        class="field__select"
        :value="actor.transition"
        @change="updateTransition"
      >
        <option value="instant">Instant</option>
        <option value="fade">Fade</option>
        <option value="slide">Slide</option>
      </select>
    </div>

    <!-- Duration (only for non-instant) -->
    <div v-if="actor.transition !== 'instant'" class="field">
      <label class="field__label">Duration</label>
      <div class="duration-row">
        <input
          type="number"
          class="field__input field__input--small"
          :value="actor.duration"
          min="0"
          max="5"
          step="0.1"
          @input="updateDuration"
        />
        <span class="duration-unit">seconds</span>
      </div>
    </div>

    <!-- Scale override -->
    <div class="field">
      <label class="field__label">SCALE SIZE [0<1[default]<999]</label>
      <input
        type="number"
        class="field__input field__input--small"
        :value="actor.scale ?? ''"
        placeholder="Default"
        min="0.01"
        step="0.1"
        @focus="handleScaleFocus"
        @change="updateScale"
      />
      <p class="field__hint">Leave empty to use registry default</p>
    </div>

    <!-- Texture override - DISABLED: To be re-enabled later
    <div class="field">
      <label class="field__label">Texture Override</label>
      <select
        class="field__select"
        :value="actor.texture ?? ''"
        @change="updateTexture"
      >
        <option value="">(Use registry default)</option>
        <option
          v-for="tex in availableTextures"
          :key="tex.filename"
          :value="tex.filename"
        >
          {{ tex.filename }}
        </option>
      </select>
    </div>
    -->

    <!-- Above Dialog -->
    <div class="field field--checkbox">
      <label class="checkbox-label">
        <input
          type="checkbox"
          :checked="actor.aboveDialog ?? false"
          @change="updateAboveDialog"
        />
        <span>Render above dialog box</span>
      </label>
    </div>

    <!-- Animation Effect Section -->
    <div class="section-divider">
      <span class="section-divider__text">Effect Animation</span>
    </div>

    <!-- Animation Type -->
    <div class="field">
      <label class="field__label">Animation Type</label>
      <select
        class="field__select"
        :value="actor.animation?.type ?? 'none'"
        @change="updateAnimationType"
      >
        <option value="none">None</option>
        <option value="shake">Shake</option>
        <option value="wiggle">Wiggle</option>
        <option value="rotate">Rotate</option>
        <option value="colorOverlay">Color Overlay</option>
        <option value="slam">Slam</option>
      </select>
    </div>

    <!-- Animation Parameters (conditional) -->
    <template v-if="actor.animation && actor.animation.type !== 'none'">
      <!-- Blocking checkbox -->
      <div class="field field--checkbox">
        <label class="checkbox-label">
          <input
            type="checkbox"
            :checked="actor.animation.blocking ?? false"
            @change="updateAnimationBlocking"
          />
          <span>Block dialog during animation</span>
        </label>
      </div>

      <!-- Duration slider -->
      <div class="field">
        <label class="field__label">Duration</label>
        <div class="position-row">
          <input
            type="range"
            class="position-slider"
            :value="actor.animation.duration ?? 0.3"
            min="0.1"
            max="2"
            step="0.1"
            @input="updateAnimationDuration"
          />
          <input
            type="number"
            class="position-input"
            :value="(actor.animation.duration ?? 0.3).toFixed(1)"
            min="0.1"
            max="2"
            step="0.1"
            @input="updateAnimationDuration"
          />
          <span class="duration-unit">s</span>
        </div>
      </div>

      <!-- Shake/Wiggle params -->
      <template v-if="actor.animation.type === 'shake' || actor.animation.type === 'wiggle'">
        <div class="field">
          <label class="field__label">Degrees</label>
          <div class="position-row">
            <input
              type="range"
              class="position-slider"
              :value="actor.animation.degrees ?? 5"
              min="1"
              max="45"
              step="1"
              @input="updateAnimationDegrees"
            />
            <input
              type="number"
              class="position-input"
              :value="actor.animation.degrees ?? 5"
              min="1"
              max="45"
              @input="updateAnimationDegrees"
            />
          </div>
        </div>
        <div class="field">
          <label class="field__label">Oscillations</label>
          <div class="position-row">
            <input
              type="range"
              class="position-slider"
              :value="actor.animation.oscillations ?? 3"
              min="1"
              max="10"
              step="1"
              @input="updateAnimationOscillations"
            />
            <input
              type="number"
              class="position-input"
              :value="actor.animation.oscillations ?? 3"
              min="1"
              max="10"
              @input="updateAnimationOscillations"
            />
          </div>
        </div>
      </template>

      <!-- Rotate params -->
      <template v-if="actor.animation.type === 'rotate'">
        <div class="field">
          <label class="field__label">Target Angle</label>
          <div class="position-row">
            <input
              type="range"
              class="position-slider"
              :value="actor.animation.angle ?? 45"
              min="-360"
              max="360"
              step="5"
              @input="updateAnimationAngle"
            />
            <input
              type="number"
              class="position-input"
              :value="actor.animation.angle ?? 45"
              min="-360"
              max="360"
              @input="updateAnimationAngle"
            />
          </div>
        </div>
        <div class="field">
          <label class="field__label">Pivot Point</label>
          <div class="position-grid">
            <div class="position-row">
              <label class="position-label">X</label>
              <input
                type="range"
                class="position-slider"
                :value="actor.animation.pivot?.[0] ?? 0.5"
                min="0"
                max="1"
                step="0.1"
                @input="updateAnimationPivotX"
              />
              <input
                type="number"
                class="position-input"
                :value="(actor.animation.pivot?.[0] ?? 0.5).toFixed(1)"
                min="0"
                max="1"
                step="0.1"
                @input="updateAnimationPivotX"
              />
            </div>
            <div class="position-row">
              <label class="position-label">Y</label>
              <input
                type="range"
                class="position-slider"
                :value="actor.animation.pivot?.[1] ?? 0.5"
                min="0"
                max="1"
                step="0.1"
                @input="updateAnimationPivotY"
              />
              <input
                type="number"
                class="position-input"
                :value="(actor.animation.pivot?.[1] ?? 0.5).toFixed(1)"
                min="0"
                max="1"
                step="0.1"
                @input="updateAnimationPivotY"
              />
            </div>
          </div>
          <p class="field__hint">0 = left/top edge, 1 = right/bottom edge</p>
        </div>
      </template>

      <!-- ColorOverlay params -->
      <template v-if="actor.animation.type === 'colorOverlay'">
        <div class="field">
          <label class="field__label">Overlay Color</label>
          <input
            type="color"
            class="field__color"
            :value="rgbToHex(actor.animation.color ?? [1, 0, 0, 1])"
            @input="updateAnimationColor"
          />
        </div>
        <div class="field">
          <label class="field__label">Tint Strength</label>
          <div class="position-row">
            <input
              type="range"
              class="position-slider"
              :value="getColorAlpha(actor.animation.color)"
              min="0"
              max="1"
              step="0.05"
              @input="updateAnimationAlpha"
            />
            <input
              type="number"
              class="position-input"
              :value="Math.round(getColorAlpha(actor.animation.color) * 100)"
              min="0"
              max="100"
              @input="updateAnimationAlphaPercent"
            />
            <span class="duration-unit">%</span>
          </div>
          <p class="field__hint">0% = no tint, 100% = full tint</p>
        </div>
        <div class="field field--checkbox">
          <label class="checkbox-label">
            <input
              type="checkbox"
              :checked="actor.animation.persist ?? false"
              @change="updateAnimationPersist"
            />
            <span>Persist tint after animation</span>
          </label>
          <p class="field__hint">
            {{ actor.animation.persist ? 'Tint stays applied' : 'Flash effect: returns to original' }}
          </p>
        </div>
      </template>

      <!-- Slam params -->
      <template v-if="actor.animation.type === 'slam'">
        <div class="field">
          <label class="field__label">Max Scale</label>
          <div class="position-row">
            <input
              type="range"
              class="position-slider"
              :value="actor.animation.slamScale ?? 1.3"
              min="1.1"
              max="2.0"
              step="0.1"
              @input="updateAnimationSlamScale"
            />
            <input
              type="number"
              class="position-input"
              :value="(actor.animation.slamScale ?? 1.3).toFixed(1)"
              min="1.1"
              max="2.0"
              step="0.1"
              @input="updateAnimationSlamScale"
            />
          </div>
        </div>
        <div class="field">
          <label class="field__label">Grow Ratio</label>
          <div class="position-row">
            <input
              type="range"
              class="position-slider"
              :value="actor.animation.growRatio ?? 0.7"
              min="0.1"
              max="0.9"
              step="0.1"
              @input="updateAnimationGrowRatio"
            />
            <input
              type="number"
              class="position-input"
              :value="(actor.animation.growRatio ?? 0.7).toFixed(1)"
              min="0.1"
              max="0.9"
              step="0.1"
              @input="updateAnimationGrowRatio"
            />
          </div>
          <p class="field__hint">Portion of duration spent growing</p>
        </div>
      </template>

      <!-- Preview button -->
      <button class="preview-animation-btn" @click="previewAnimation">
        Preview Animation
      </button>
    </template>

    <!-- Actor Index (read-only) -->
    <div class="field field--readonly">
      <label class="field__label">Actor Index</label>
      <code class="field__code">{{ actorIndex }}</code>
    </div>
  </div>

  <div v-else class="actor-properties actor-properties--empty">
    <p>Select an actor to edit its properties</p>
  </div>
</template>

<style scoped>
.actor-properties {
  padding: 12px;
}

.actor-properties--empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: #666;
  font-style: italic;
}

.actor-properties__header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid #333;
}

.actor-properties__title {
  font-size: 14px;
  font-weight: 600;
  color: #ccc;
}

.back-btn {
  padding: 4px 10px;
  background: #374151;
  color: #ddd;
  border: none;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
}

.back-btn:hover {
  background: #4b5563;
}

.field {
  margin-bottom: 16px;
}

.field--readonly {
  opacity: 0.7;
}

.field--checkbox {
  margin-top: 8px;
}

.field__label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  color: #888;
  margin-bottom: 6px;
}

.field__input,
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

.field__input--small {
  width: 80px;
}

.field__input:focus,
.field__select:focus {
  outline: none;
  border-color: #3b82f6;
}

.field__select {
  cursor: pointer;
}

.field__hint {
  font-size: 11px;
  color: #666;
  font-style: italic;
  margin: 4px 0 0 0;
}

.field__code {
  display: block;
  padding: 6px 8px;
  background: #2d2d2d;
  border-radius: 4px;
  font-size: 10px;
  color: #888;
}

.position-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.position-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.position-label {
  width: 20px;
  font-size: 12px;
  color: #888;
  font-weight: 600;
}

.position-slider {
  flex: 1;
  height: 6px;
  background: #2d2d2d;
  border-radius: 3px;
  cursor: pointer;
  -webkit-appearance: none;
}

.position-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 14px;
  height: 14px;
  background: #3b82f6;
  border-radius: 50%;
  cursor: pointer;
}

.position-input {
  width: 60px;
  padding: 4px 6px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  color: #eee;
  font-size: 12px;
  text-align: right;
}

.duration-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.duration-unit {
  font-size: 12px;
  color: #666;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 13px;
  color: #ddd;
}

.checkbox-label input[type="checkbox"] {
  width: 16px;
  height: 16px;
  cursor: pointer;
}

.section-divider {
  display: flex;
  align-items: center;
  margin: 20px 0 16px 0;
  padding-top: 16px;
  border-top: 1px solid #333;
}

.section-divider__text {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  color: #888;
  letter-spacing: 0.5px;
}

.field__color {
  width: 100%;
  height: 36px;
  padding: 2px;
  background: #2d2d2d;
  border: 1px solid #444;
  border-radius: 4px;
  cursor: pointer;
}

.field__color::-webkit-color-swatch-wrapper {
  padding: 2px;
}

.field__color::-webkit-color-swatch {
  border-radius: 2px;
  border: none;
}

.preview-animation-btn {
  width: 100%;
  padding: 10px 16px;
  margin-top: 8px;
  background: #3b82f6;
  color: #fff;
  border: none;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s ease;
}

.preview-animation-btn:hover {
  background: #2563eb;
}

.preview-animation-btn:active {
  background: #1d4ed8;
}

/* Inherited actor styles */
.inherited-notice {
  padding: 12px;
  background: #2a2a3a;
  border: 1px solid #3b82f6;
  border-radius: 4px;
  margin-bottom: 16px;
}

.inherited-notice p {
  margin: 0 0 4px;
  color: #9ca3af;
  font-size: 12px;
}

.inherited-notice p:last-child {
  margin-bottom: 0;
}

.inherited-notice__hint {
  color: #6b7280 !important;
  font-style: italic;
}

.add-command-btn {
  width: 100%;
  padding: 12px 16px;
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  margin-top: 16px;
}

.add-command-btn:hover {
  background: #2563eb;
}

.add-command-btn:active {
  background: #1d4ed8;
}
</style>
