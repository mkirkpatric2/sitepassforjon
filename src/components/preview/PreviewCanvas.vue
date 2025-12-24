<script setup lang="ts">
/**
 * PreviewCanvas Component
 *
 * Canvas 2D renderer for dialog preview.
 * Renders background, actors, and dialog box with animation support.
 */
import { ref, onMounted, onUnmounted, watch, computed, nextTick } from 'vue';
import { useDialogStore } from '@/stores/dialogStore';
import { useEditorStore } from '@/stores/editorStore';
import { useAssetStore } from '@/stores/assetStore';
import { usePreviewAnimation } from '@/composables/usePreviewAnimation';
import { usePlayback } from '@/composables/usePlayback';
import { PREVIEW_CONFIG, ASPECT_RATIO } from '@/globals';
import type { DialogLine, BackgroundCommand, ActorCommand } from '@/types';
import type { ActorPreviewState } from '@/types/editor';

interface Props {
  isFullscreen?: boolean;
}
const props = withDefaults(defineProps<Props>(), {
  isFullscreen: false
});

const dialogStore = useDialogStore();
const editorStore = useEditorStore();
const assetStore = useAssetStore();

const {
  backgroundAnimation,
  animateActor,
  animateBackground,
  clearAnimations,
  getActorAnimState,
  setOnAnimationFrame,
  removeActorAnimation,
  isAnimating,
  triggerEffectAnimation
} = usePreviewAnimation();

usePlayback(isAnimating);

const canvas = ref<HTMLCanvasElement | null>(null);
const container = ref<HTMLDivElement | null>(null);
const resizeObserver = ref<ResizeObserver | null>(null);

// Cache for loaded images
const imageCache = new Map<string, HTMLImageElement>();

// Actor bounds for hit detection (populated during draw)
interface ActorBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}
const actorBoundsMap = new Map<string, ActorBounds>();

// Temporary drag position (for visual feedback)
const dragPreviewPos = ref<{ actorId: string; x: number; y: number } | null>(null);

// Choice button state
const hoveredChoiceIndex = ref<number | null>(null);
interface ChoiceButtonBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}
const choiceButtonBounds = ref<ChoiceButtonBounds[]>([]);

// Drop target visual state
const isDropTarget = ref(false);

// Inline editing state (fullscreen only)
const editingField = ref<'speaker' | 'text' | null>(null);
const editValue = ref('');
const speakerInputRef = ref<HTMLInputElement | null>(null);
const textInputRef = ref<HTMLTextAreaElement | null>(null);
interface DialogBoxBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}
const dialogBoxBounds = ref<DialogBoxBounds | null>(null);

/**
 * Get or load an image from cache
 */
async function getImage(filename: string): Promise<HTMLImageElement | null> {
  // Check cache first
  if (imageCache.has(filename)) {
    return imageCache.get(filename)!;
  }

  // Get data URL from asset store
  const dataUrl = assetStore.getDataUrl(filename);
  if (!dataUrl) return null;

  // Load image
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      imageCache.set(filename, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * Get the texture filename for an actor command
 * Uses override if provided, otherwise falls back to registry
 */
function getActorTexture(cmd: ActorCommand): string {
  if (cmd.texture) {
    return cmd.texture;
  }
  const actorDef = dialogStore.actorRegistry.actors[cmd.id];
  return actorDef?.texture || '';
}

/**
 * Get the scale for an actor command
 * Uses override if provided, otherwise falls back to registry
 */
function getActorScale(cmd: ActorCommand): number {
  if (cmd.scale !== undefined) {
    return cmd.scale;
  }
  const actorDef = dialogStore.actorRegistry.actors[cmd.id];
  return actorDef?.scale || 1.0;
}

/**
 * Compute preview state by walking from start to a given line index
 */
function computeStateUpTo(maxIndex: number) {
  const lines = dialogStore.clip.lines;

  let background: BackgroundCommand | null = null;
  let currentLine: DialogLine | null = null;
  const visibleActors = new Map<string, ActorPreviewState>();

  for (let i = 0; i <= maxIndex && i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    if (line.background) {
      background = line.background;
    }

    if (line.actors) {
      for (const cmd of line.actors) {
        if (cmd.action === 'show') {
          visibleActors.set(cmd.id, {
            actorId: cmd.id,
            x: cmd.x,
            y: cmd.y,
            scale: getActorScale(cmd),
            opacity: 1.0,
            texture: getActorTexture(cmd),
            aboveDialog: cmd.aboveDialog ?? false
          });
        } else if (cmd.action === 'hide') {
          // Only delete if past line (animation complete), keep for current line
          if (i < maxIndex) {
            visibleActors.delete(cmd.id);
          }
        } else if (cmd.action === 'move') {
          const existing = visibleActors.get(cmd.id);
          if (existing) {
            visibleActors.set(cmd.id, {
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

    if (i === maxIndex) {
      currentLine = line;
    }
  }

  return { background, currentLine, visibleActors };
}

/**
 * Computed preview state at current line index
 */
const previewState = computed(() => {
  return computeStateUpTo(editorStore.previewState.currentLineIndex);
});

/** Show choice buttons when: has choices AND (skipAnimations OR no active animations) */
const showChoiceButtons = computed(() => {
  const line = previewState.value.currentLine;
  if (!line?.choices || line.choices.length === 0) return false;
  return editorStore.skipAnimations || !isAnimating.value;
});

/**
 * Draw the preview
 */
async function draw() {
  const ctx = canvas.value?.getContext('2d');
  if (!ctx || !canvas.value) {
    console.warn('[Draw] Skipped: no canvas context');
    return;
  }

  const w = canvas.value.width;
  const h = canvas.value.height;

  // Clear canvas
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, w, h);

  const { background, currentLine, visibleActors } = previewState.value;

  // Draw background with animation support
  await drawBackground(ctx, w, h, background);

  // Collect actors by render order
  const actorsBelowDialog: ActorPreviewState[] = [];
  const actorsAboveDialog: ActorPreviewState[] = [];

  for (const [, actor] of visibleActors) {
    if (actor.aboveDialog) {
      actorsAboveDialog.push(actor);
    } else {
      actorsBelowDialog.push(actor);
    }
  }

  // Draw actors below dialog box
  await drawActors(ctx, w, h, actorsBelowDialog);

  // Draw dialog box at bottom
  if (currentLine) {
    drawDialogBox(ctx, w, h, currentLine);

    // Draw choice buttons if visible
    if (showChoiceButtons.value && currentLine.choices) {
      drawChoiceButtons(ctx, w, h, currentLine.choices);
    }
  } else if (dialogStore.lineCount === 0) {
    // Empty state
    ctx.fillStyle = '#666';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No dialog lines', w / 2, h / 2);
  }

  // Draw actors above dialog box
  await drawActors(ctx, w, h, actorsAboveDialog);
}

/**
 * Draw background with crossfade animation support
 */
async function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  background: BackgroundCommand | null
) {
  const bgAnim = backgroundAnimation.value;

  if (bgAnim && bgAnim.isAnimating) {
    // Crossfade: draw old background at full opacity, new at animated opacity
    if (bgAnim.oldImage) {
      const oldImg = await getImage(bgAnim.oldImage);
      if (oldImg) {
        ctx.drawImage(oldImg, 0, 0, w, h);
      }
    }
    const newImg = await getImage(bgAnim.newImage);
    if (newImg) {
      ctx.globalAlpha = bgAnim.opacity;
      ctx.drawImage(newImg, 0, 0, w, h);
      ctx.globalAlpha = 1.0;
    }
  } else if (background) {
    const bgImage = await getImage(background.image);
    if (bgImage) {
      ctx.drawImage(bgImage, 0, 0, w, h);
    } else {
      console.warn('[Draw] Background not found in assets:', background.image);
      ctx.fillStyle = '#2d3748';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ef4444';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Missing: ${background.image}`, w / 2, 20);
    }
  }
}

/**
 * Draw a list of actors
 */
async function drawActors(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  actors: ActorPreviewState[]
) {
  for (const actor of actors) {
    await drawActor(ctx, w, h, actor);
  }
}

/**
 * Draw a single actor with animation and drag support
 */
async function drawActor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  actor: ActorPreviewState
) {
  // Check for drag preview override
  const dragPreview = dragPreviewPos.value;
  const isDragging = !!(dragPreview && dragPreview.actorId === actor.actorId);

  // Check for animation state
  const animState = getActorAnimState(actor.actorId);
  let x = animState ? animState.x : actor.x;
  let y = animState ? animState.y : actor.y;
  const opacity = animState ? animState.opacity : actor.opacity;

  // Use drag preview position if dragging
  if (isDragging) {
    x = dragPreview.x;
    y = dragPreview.y;
  }

  if (!actor.texture) {
    const bounds = drawActorPlaceholder(ctx, w, h, { ...actor, x, y, opacity }, isDragging);
    actorBoundsMap.set(actor.actorId, bounds);
    return;
  }

  const img = await getImage(actor.texture);
  if (!img) {
    const bounds = drawActorPlaceholder(ctx, w, h, { ...actor, x, y, opacity }, isDragging);
    actorBoundsMap.set(actor.actorId, bounds);
    return;
  }

  // Get effect animation values
  const rotation = animState?.rotation ?? 0;
  const effectScale = animState?.scale ?? 1;
  const colorTint = animState?.colorTint ?? null;

  // Scale relative to base viewport dimensions
  const baseRatioW = img.width / PREVIEW_CONFIG.BASE_WIDTH;
  const baseRatioH = img.height / PREVIEW_CONFIG.BASE_HEIGHT;
  const scaledWidth = baseRatioW * w * actor.scale * effectScale;
  const scaledHeight = baseRatioH * h * actor.scale * effectScale;

  // Convert normalized coords to canvas coords (top-left corner)
  const topLeftX = x * w;
  const topLeftY = y * h;

  // Store bounds for hit detection
  actorBoundsMap.set(actor.actorId, {
    x: topLeftX,
    y: topLeftY,
    width: scaledWidth,
    height: scaledHeight
  });

  // Get pivot from animation params (default center)
  const pivot = animState?.effectParams?.pivot ?? [0.5, 0.5];
  const pivotX = pivot[0] * scaledWidth;
  const pivotY = pivot[1] * scaledHeight;

  // Draw image with rotation and effects
  ctx.save();
  ctx.globalAlpha = opacity;

  // Translate to actor top-left
  ctx.translate(topLeftX, topLeftY);

  // Rotate around pivot: translate to pivot, rotate, translate back
  if (rotation !== 0) {
    ctx.translate(pivotX, pivotY);
    ctx.rotate(rotation * Math.PI / 180);
    ctx.translate(-pivotX, -pivotY);
  }

  // Check if we need color overlay (RGBA: alpha is blend strength)
  const tintAlpha = colorTint?.[3] ?? 0;
  const hasColorTint = colorTint && tintAlpha > 0;

  if (hasColorTint) {
    // Use offscreen canvas to isolate sprite for color overlay
    const offscreen = document.createElement('canvas');
    offscreen.width = scaledWidth;
    offscreen.height = scaledHeight;
    const offCtx = offscreen.getContext('2d')!;

    // Draw sprite to offscreen canvas
    offCtx.drawImage(img, 0, 0, scaledWidth, scaledHeight);

    // Apply color overlay only where sprite has pixels
    // Alpha from colorTint[3] controls blend strength
    offCtx.globalCompositeOperation = 'source-atop';
    offCtx.fillStyle = `rgba(${Math.round(colorTint[0] * 255)}, ${Math.round(colorTint[1] * 255)}, ${Math.round(colorTint[2] * 255)}, ${tintAlpha})`;
    offCtx.fillRect(0, 0, scaledWidth, scaledHeight);

    // Draw the composited result to main canvas
    ctx.drawImage(offscreen, 0, 0);
  } else {
    // No color tint - draw directly
    ctx.drawImage(img, 0, 0, scaledWidth, scaledHeight);
  }

  ctx.restore();

  // Draw selection highlight if dragging (after restore to use absolute coords)
  if (isDragging) {
    ctx.strokeStyle = '#4a6fa5';
    ctx.lineWidth = 2;
    ctx.strokeRect(
      topLeftX - 2,
      topLeftY - 2,
      scaledWidth + 4,
      scaledHeight + 4
    );
  }

  ctx.globalAlpha = 1.0;
}

/**
 * Draw a placeholder for an actor without texture
 */
function drawActorPlaceholder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  actor: ActorPreviewState,
  isDragging = false
): ActorBounds {
  // 60px placeholder relative to base width
  const baseSize = 60 / PREVIEW_CONFIG.BASE_WIDTH;
  const size = baseSize * w * actor.scale;
  const topLeftX = actor.x * w;
  const topLeftY = actor.y * h;

  // Draw placeholder box
  ctx.globalAlpha = actor.opacity;
  ctx.fillStyle = '#4a5568';
  ctx.fillRect(topLeftX, topLeftY, size, size);

  // Draw border
  ctx.strokeStyle = isDragging ? '#4a6fa5' : '#718096';
  ctx.lineWidth = isDragging ? 3 : 2;
  ctx.strokeRect(topLeftX, topLeftY, size, size);

  // Draw actor ID (centered in placeholder)
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(actor.actorId, topLeftX + size / 2, topLeftY + size / 2 + 4);

  ctx.globalAlpha = 1.0;

  return {
    x: topLeftX,
    y: topLeftY,
    width: size,
    height: size
  };
}

/**
 * Draw the dialog box
 */
function drawDialogBox(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  line: DialogLine
) {
  const boxHeight = h * 0.25;
  const boxY = h - boxHeight - 10;
  const boxX = 10;
  const boxWidth = w - 20;

  // Store bounds for inline editing overlay positioning
  dialogBoxBounds.value = { x: boxX, y: boxY, width: boxWidth, height: boxHeight };

  // Box background
  ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 8);
  ctx.fill();

  // Box border
  ctx.strokeStyle = '#4a5568';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Speaker name
  const speaker = line.speaker || 'Narrator';
  ctx.fillStyle = '#f7fafc';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(speaker, boxX + 12, boxY + 24);

  // Dialog text (with word wrap)
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '13px sans-serif';
  const text = line.text || '(no text)';
  wrapText(ctx, text, boxX + 12, boxY + 48, boxWidth - 24, 18);
}

/**
 * Word wrap text
 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(' ');
  let line = '';
  let currentY = y;

  for (const word of words) {
    const testLine = line + word + ' ';
    const metrics = ctx.measureText(testLine);

    if (metrics.width > maxWidth && line !== '') {
      ctx.fillText(line.trim(), x, currentY);
      line = word + ' ';
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line.trim(), x, currentY);
}

/**
 * Draw choice buttons above dialog box (matching C++ styling)
 */
function drawChoiceButtons(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  choices: string[]
) {
  choiceButtonBounds.value = [];

  // Button dimensions (scaled from C++ 400x40 at base resolution)
  const btnWidth = (400 / PREVIEW_CONFIG.BASE_WIDTH) * w;
  const btnHeight = (40 / PREVIEW_CONFIG.BASE_HEIGHT) * h;
  const btnSpacing = (10 / PREVIEW_CONFIG.BASE_HEIGHT) * h;

  // Dialog box position (must match drawDialogBox)
  const boxHeight = h * 0.25;
  const boxY = h - boxHeight - 10;

  // Stack buttons above dialog box
  const totalHeight = choices.length * btnHeight + (choices.length - 1) * btnSpacing;
  const startY = boxY - totalHeight - 20;
  const centerX = w / 2;

  for (let i = 0; i < choices.length; i++) {
    const btnY = startY + i * (btnHeight + btnSpacing);
    const btnX = centerX - btnWidth / 2;
    const isHovered = hoveredChoiceIndex.value === i;

    choiceButtonBounds.value.push({ x: btnX, y: btnY, width: btnWidth, height: btnHeight });

    // Button background (C++: dark blue-gray default, lighter blue hover)
    ctx.fillStyle = isHovered ? '#4d80b3' : '#334766';
    ctx.beginPath();
    ctx.roundRect(btnX, btnY, btnWidth, btnHeight, 6);
    ctx.fill();

    // Button border
    ctx.strokeStyle = isHovered ? '#6a9fd4' : '#4a5568';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Button text (C++: off-white default, yellow-white hover)
    ctx.fillStyle = isHovered ? '#ffffcc' : '#e6e6e6';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(choices[i] ?? '', centerX, btnY + btnHeight / 2);
  }

  ctx.textBaseline = 'alphabetic';
}

/**
 * Resize canvas to fit container while maintaining aspect ratio
 */
function resizeCanvas() {
  if (!canvas.value || !container.value) return;

  const rect = container.value.getBoundingClientRect();

  // Fit within container while maintaining aspect ratio
  let w = rect.width;
  let h = w / ASPECT_RATIO;

  if (h > rect.height) {
    h = rect.height;
    w = h * ASPECT_RATIO;
  }

  canvas.value.width = w;
  canvas.value.height = h;

  draw();
}

/**
 * Hit test actors at mouse position
 * Returns actor ID of topmost hit, or null
 */
function hitTestActors(mouseX: number, mouseY: number): string | null {
  // Test in reverse order (topmost actor last in render = first hit)
  const actors = Array.from(previewState.value.visibleActors.values()).reverse();
  for (const actor of actors) {
    const bounds = actorBoundsMap.get(actor.actorId);
    if (!bounds) continue;
    if (
      mouseX >= bounds.x &&
      mouseX <= bounds.x + bounds.width &&
      mouseY >= bounds.y &&
      mouseY <= bounds.y + bounds.height
    ) {
      return actor.actorId;
    }
  }
  return null;
}

/** Hit test choice buttons. Returns choice index or null. */
function hitTestChoiceButtons(mouseX: number, mouseY: number): number | null {
  for (let i = 0; i < choiceButtonBounds.value.length; i++) {
    const b = choiceButtonBounds.value[i]!;
    if (mouseX >= b.x && mouseX <= b.x + b.width &&
        mouseY >= b.y && mouseY <= b.y + b.height) {
      return i;
    }
  }
  return null;
}

/** Handle clicking a choice button - navigate and select */
function handleChoiceClick(choiceIndex: number) {
  const currentLine = previewState.value.currentLine;
  if (!currentLine) return;

  editorStore.selectChoice(currentLine.id, choiceIndex);

  const targetId = currentLine.choiceTargetIds?.[choiceIndex];
  if (targetId) {
    const targetIndex = dialogStore.getLineIndex(targetId);
    if (targetIndex >= 0) {
      editorStore.setPreviewLine(targetIndex);
    }
  }
}

/**
 * Get canvas-relative mouse position
 */
function getCanvasMousePos(e: MouseEvent): { x: number; y: number } | null {
  if (!canvas.value) return null;
  const rect = canvas.value.getBoundingClientRect();
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top
  };
}

/**
 * Mouse down handler - handle button clicks or start actor drag
 */
function onMouseDown(e: MouseEvent) {
  const pos = getCanvasMousePos(e);
  if (!pos || !canvas.value) return;

  // Check for choice button click first (always available)
  if (showChoiceButtons.value) {
    const choiceIndex = hitTestChoiceButtons(pos.x, pos.y);
    if (choiceIndex !== null) {
      handleChoiceClick(choiceIndex);
      return;
    }
  }

  // Actor drag only in edit mode
  if (!editorStore.isEditMode) return;

  const hitActorId = hitTestActors(pos.x, pos.y);
  if (hitActorId) {
    const actor = previewState.value.visibleActors.get(hitActorId);
    if (actor) {
      editorStore.startDrag({
        actorId: hitActorId,
        startMouseX: pos.x,
        startMouseY: pos.y,
        startActorX: actor.x,
        startActorY: actor.y
      });
      dragPreviewPos.value = { actorId: hitActorId, x: actor.x, y: actor.y };
    }
  }
}

/**
 * Mouse move handler - track hover and update drag preview
 */
function onMouseMove(e: MouseEvent) {
  const pos = getCanvasMousePos(e);
  if (!pos) return;

  // Track hover state for choice buttons
  if (showChoiceButtons.value) {
    const newHovered = hitTestChoiceButtons(pos.x, pos.y);
    if (newHovered !== hoveredChoiceIndex.value) {
      hoveredChoiceIndex.value = newHovered;
      draw();
    }
  }

  // Handle actor drag
  if (!editorStore.dragState || !canvas.value) return;

  const drag = editorStore.dragState;
  const deltaX = (pos.x - drag.startMouseX) / canvas.value.width;
  const deltaY = (pos.y - drag.startMouseY) / canvas.value.height;

  // Clamp to 0-1 range
  const newX = Math.max(0, Math.min(1, drag.startActorX + deltaX));
  const newY = Math.max(0, Math.min(1, drag.startActorY + deltaY));

  dragPreviewPos.value = { actorId: drag.actorId, x: newX, y: newY };
  draw();
}

/**
 * Mouse up handler - commit position change
 */
function onMouseUp() {
  if (!editorStore.dragState || !dragPreviewPos.value) {
    endDrag();
    return;
  }

  const { actorId, x, y } = dragPreviewPos.value;
  commitActorPosition(actorId, x, y);
  removeActorAnimation(actorId);
  endDrag();
}

/**
 * Cancel drag
 */
function endDrag() {
  editorStore.endDrag();
  dragPreviewPos.value = null;
  draw();
}

/** Handle mouse leaving the canvas */
function handleMouseLeave() {
  hoveredChoiceIndex.value = null;
  if (editorStore.dragState) {
    endDrag();
  } else {
    draw();
  }
}

/** Double-click handler for inline text editing (fullscreen only) */
function onDoubleClick(e: MouseEvent) {
  if (!props.isFullscreen) return;

  const pos = getCanvasMousePos(e);
  if (!pos || !dialogBoxBounds.value) return;

  const bounds = dialogBoxBounds.value;

  // Check if click is within dialog box
  if (pos.x < bounds.x || pos.x > bounds.x + bounds.width ||
      pos.y < bounds.y || pos.y > bounds.y + bounds.height) {
    return;
  }

  const currentLine = previewState.value.currentLine;
  if (!currentLine) return;

  // Speaker zone: top ~32px of box
  const speakerZoneHeight = 32;
  if (pos.y < bounds.y + speakerZoneHeight) {
    startEditSpeaker(currentLine);
  } else {
    startEditText(currentLine);
  }
}

function startEditSpeaker(line: DialogLine) {
  editingField.value = 'speaker';
  editValue.value = line.speaker;
  nextTick(() => {
    speakerInputRef.value?.focus();
    speakerInputRef.value?.select();
  });
}

function startEditText(line: DialogLine) {
  editingField.value = 'text';
  editValue.value = line.text;
  nextTick(() => {
    textInputRef.value?.focus();
    textInputRef.value?.select();
  });
}

function commitEdit() {
  if (!editingField.value) return;

  const currentLine = previewState.value.currentLine;
  if (!currentLine) {
    cancelEdit();
    return;
  }

  if (editingField.value === 'speaker') {
    dialogStore.updateLine(currentLine.id, { speaker: editValue.value });
  } else {
    dialogStore.updateLine(currentLine.id, { text: editValue.value });
  }

  editingField.value = null;
  editValue.value = '';
}

function cancelEdit() {
  editingField.value = null;
  editValue.value = '';
}

/**
 * Commit actor position to dialog store
 */
function commitActorPosition(actorId: string, newX: number, newY: number) {
  const currentLineIndex = editorStore.previewState.currentLineIndex;
  const currentLine = dialogStore.clip.lines[currentLineIndex];
  if (!currentLine) return;

  // Check if actor has a command on current line
  const existingCmdIndex = currentLine.actors?.findIndex(
    (cmd) => cmd.id === actorId && (cmd.action === 'show' || cmd.action === 'move')
  );

  if (existingCmdIndex !== undefined && existingCmdIndex >= 0) {
    // Update existing command with new position
    dialogStore.updateActorCommand(currentLine.id, existingCmdIndex, {
      x: newX,
      y: newY
    });
  } else {
    // Insert new move command
    dialogStore.addActorCommand(currentLine.id, {
      id: actorId,
      action: 'move',
      x: newX,
      y: newY,
      transition: 'instant',
      duration: 0.3
    });
  }
}

/** Convert drop event to normalized canvas coordinates */
function dropToNormalizedCoords(event: DragEvent): { x: number; y: number } {
  if (!canvas.value) return { x: 0.5, y: 0.5 };
  const rect = canvas.value.getBoundingClientRect();
  const canvasX = event.clientX - rect.left;
  const canvasY = event.clientY - rect.top;
  return {
    x: Math.max(0, Math.min(1, canvasX / canvas.value.width)),
    y: Math.max(0, Math.min(1, canvasY / canvas.value.height))
  };
}

/** Handle dragover - allow drop if in edit mode */
function handleDragOver(event: DragEvent) {
  if (editorStore.isEditMode) {
    // Must match effectAllowed='move' from AssetPane
    event.dataTransfer!.dropEffect = 'move';
  }
}

/** Handle dragenter - show drop target highlight */
function handleDragEnter() {
  if (editorStore.isEditMode) {
    isDropTarget.value = true;
  }
}

/** Handle dragleave - hide drop target highlight */
function handleDragLeave() {
  isDropTarget.value = false;
}

/** Handle asset drop from AssetPane */
function handleAssetDrop(event: DragEvent) {
  isDropTarget.value = false;
  if (!editorStore.isEditMode) {
    console.warn('[DnD:Canvas] Drop rejected: not in edit mode');
    return;
  }

  const category = event.dataTransfer?.getData('asset-category');
  const filename = event.dataTransfer?.getData('asset-filename');
  const actorId = event.dataTransfer?.getData('asset-actor-id');

  if (!category || !filename) {
    console.warn('[DnD:Canvas] Drop rejected: missing category or filename');
    return;
  }

  const currentLineIndex = editorStore.previewState.currentLineIndex;
  const currentLine = dialogStore.clip.lines[currentLineIndex];
  if (!currentLine) {
    console.warn('[DnD:Canvas] Drop rejected: no line at index', currentLineIndex);
    return;
  }

  if (category === 'actor') {
    // Find or create actor from texture filename
    const resolvedActorId = actorId || findOrCreateActorFromTexture(filename);
    if (resolvedActorId) {
      handleActorDrop(resolvedActorId, event);
    } else {
      console.warn('[DnD:Canvas] Actor drop failed: could not resolve actor ID');
    }
  } else if (category === 'background') {
    handleBackgroundDrop(filename);
  } else if (category === 'textbox') {
    handleTextboxDrop(filename);
  }
}

/**
 * Find existing actor using texture, or create a new actor group
 */
function findOrCreateActorFromTexture(filename: string): string | null {
  // Check if any existing actor uses this texture
  for (const [actorId, actor] of Object.entries(dialogStore.actorRegistry.actors)) {
    if (actor.texture === filename) {
      return actorId;
    }
  }

  // No existing actor - create a new one
  // Extract name from filename (e.g., "hero_sprite.png" -> "hero_sprite")
  const baseName = filename.replace(/\.[^/.]+$/, '');
  // Sanitize for use as actor ID (alphanumeric and underscore only)
  const actorId = baseName.replace(/[^a-zA-Z0-9_]/g, '_');

  // Create actor group with single texture
  dialogStore.addActorGroup(actorId, 1.0);
  dialogStore.addTextureToGroup(actorId, 'default', filename);

  return actorId;
}

/** Handle actor drop - show if not visible, move if visible */
function handleActorDrop(actorId: string, event: DragEvent) {
  const { x, y } = dropToNormalizedCoords(event);
  const currentLineIndex = editorStore.previewState.currentLineIndex;
  const currentLine = dialogStore.clip.lines[currentLineIndex];
  if (!currentLine) {
    console.warn('[DnD:Canvas] Actor drop failed: no current line');
    return;
  }

  // Check if actor is already visible (state BEFORE current line)
  const prevState = computeStateUpTo(currentLineIndex - 1);
  const isVisible = prevState.visibleActors.has(actorId);

  if (isVisible) {
    // Use existing commit logic for move
    commitActorPosition(actorId, x, y);
  } else {
    // Add show command
    dialogStore.addActorCommand(currentLine.id, {
      id: actorId,
      action: 'show',
      x,
      y,
      transition: 'instant',
      duration: 0
    });
  }
  draw();
}

/** Handle background drop - set as current line's background */
function handleBackgroundDrop(filename: string) {
  const currentLineIndex = editorStore.previewState.currentLineIndex;
  const currentLine = dialogStore.clip.lines[currentLineIndex];
  if (!currentLine) {
    console.warn('[DnD:Canvas] Background drop failed: no current line');
    return;
  }

  dialogStore.updateLine(currentLine.id, {
    background: {
      image: filename,
      transition: 'instant',
      duration: 0
    }
  });
  draw();
}

/** Handle textbox drop - confirm before setting clip's textbox */
function handleTextboxDrop(filename: string) {
  if (confirm('Replace textbox texture for entire clip?')) {
    dialogStore.setTextboxTexture(filename);
    draw();
  }
}

/**
 * Trigger animations for the current line's commands
 */
function triggerLineAnimations(lineIndex: number) {
  const line = dialogStore.clip.lines[lineIndex];
  if (!line) return;

  // Get state BEFORE this line (not after) for correct animation start positions
  const prevState = computeStateUpTo(lineIndex - 1);

  // Trigger background animation
  if (line.background && line.background.transition !== 'instant') {
    animateBackground(line.background, prevState.background?.image ?? null);
  }

  // Trigger actor animations
  if (line.actors) {
    for (const cmd of line.actors) {
      if (cmd.transition === 'instant') continue;

      const currentActorState = prevState.visibleActors.get(cmd.id);
      const actorDef = dialogStore.actorRegistry.actors[cmd.id];
      const texture = cmd.texture || actorDef?.texture || '';
      const scale = cmd.scale ?? actorDef?.scale ?? 1.0;

      animateActor(cmd, currentActorState ?? null, texture, scale);
    }
  }
}

/**
 * Handle line index change - trigger animations or skip
 */
function handleLineChange(newIndex: number, oldIndex: number) {
  // Skip if going backward - no animations
  if (newIndex < oldIndex) {
    clearAnimations();
    draw();
    return;
  }

  // Skip animations if setting is enabled
  if (editorStore.skipAnimations) {
    clearAnimations();
    draw();
    return;
  }

  // Clear any existing animations before starting new ones
  clearAnimations();
  // Trigger animations for the new line
  triggerLineAnimations(newIndex);
  draw();
}

// Watch for line index changes (animation trigger)
watch(
  () => editorStore.previewState.currentLineIndex,
  (newIndex, oldIndex) => {
    if (newIndex !== oldIndex) {
      hoveredChoiceIndex.value = null;
      handleLineChange(newIndex, oldIndex ?? -1);
    }
  }
);

// Watch for other state changes (static redraw)
watch(
  () => [
    dialogStore.clip.lines,
    dialogStore.actorRegistry.actors,
    assetStore.assets.size
  ],
  () => draw(),
  { deep: true }
);

// Watch for effect animation trigger from ActorProperties preview button
watch(
  () => editorStore.effectAnimationTrigger,
  (trigger) => {
    if (trigger && trigger.params.type !== 'none') {
      const actorState = previewState.value.visibleActors.get(trigger.actorId);
      triggerEffectAnimation(
        trigger.actorId,
        trigger.params,
        actorState ? { x: actorState.x, y: actorState.y, opacity: actorState.opacity } : null
      );
      editorStore.clearEffectAnimationTrigger();
    }
  }
);

onMounted(() => {
  resizeCanvas();
  // Use ResizeObserver to detect container size changes (panel resizing)
  if (container.value) {
    resizeObserver.value = new ResizeObserver(() => resizeCanvas());
    resizeObserver.value.observe(container.value);
  }
  setOnAnimationFrame(() => draw());
});

onUnmounted(() => {
  resizeObserver.value?.disconnect();
});
</script>

<template>
  <div
    ref="container"
    class="preview-canvas"
    :class="{ 'preview-canvas--drop-target': isDropTarget }"
    @dragover.prevent="handleDragOver"
    @dragenter.prevent="handleDragEnter"
    @dragleave="handleDragLeave"
    @drop.prevent="handleAssetDrop"
  >
    <canvas
      ref="canvas"
      :class="{
        'canvas--edit-mode': editorStore.isEditMode,
        'canvas--dragging': editorStore.dragState,
        'canvas--button-hover': hoveredChoiceIndex !== null,
        'canvas--drop-target': isDropTarget
      }"
      @mousedown="onMouseDown"
      @mousemove="onMouseMove"
      @mouseup="onMouseUp"
      @mouseleave="handleMouseLeave"
      @dblclick="onDoubleClick"
    ></canvas>

    <!-- Inline editing overlays (fullscreen only) -->
    <template v-if="props.isFullscreen && editingField && dialogBoxBounds && canvas">
      <input
        v-if="editingField === 'speaker'"
        ref="speakerInputRef"
        v-model="editValue"
        class="inline-edit inline-edit--speaker"
        :style="{
          left: `${dialogBoxBounds.x + 12}px`,
          top: `${dialogBoxBounds.y + 8}px`,
          width: `${dialogBoxBounds.width - 24}px`
        }"
        @blur="commitEdit"
        @keydown.enter="commitEdit"
        @keydown.escape="cancelEdit"
      />
      <textarea
        v-if="editingField === 'text'"
        ref="textInputRef"
        v-model="editValue"
        class="inline-edit inline-edit--text"
        :style="{
          left: `${dialogBoxBounds.x + 12}px`,
          top: `${dialogBoxBounds.y + 36}px`,
          width: `${dialogBoxBounds.width - 24}px`,
          height: `${dialogBoxBounds.height - 48}px`
        }"
        @blur="commitEdit"
        @keydown.escape="cancelEdit"
      ></textarea>
    </template>
  </div>
</template>

<style scoped>
.preview-canvas {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #0d0d0d;
}

.preview-canvas--drop-target {
  outline: 2px dashed #4a9eff;
  outline-offset: -2px;
}

canvas {
  background: #1a1a2e;
  border-radius: 4px;
}

canvas.canvas--edit-mode {
  cursor: crosshair;
}

canvas.canvas--dragging {
  cursor: grabbing;
}

canvas.canvas--button-hover {
  cursor: pointer;
}

canvas.canvas--drop-target {
  outline: 2px dashed #4a9eff;
  outline-offset: -2px;
}

.inline-edit {
  position: absolute;
  background: rgba(0, 0, 0, 0.9);
  border: 1px solid #4a9eff;
  border-radius: 4px;
  padding: 4px 8px;
  color: #f7fafc;
  font-family: sans-serif;
  outline: none;
  box-sizing: border-box;
  z-index: 10;
}

.inline-edit--speaker {
  height: 24px;
  font-size: 14px;
  font-weight: bold;
}

.inline-edit--text {
  font-size: 13px;
  resize: none;
  line-height: 1.4;
}

.inline-edit:focus {
  border-color: #6ab0ff;
  box-shadow: 0 0 0 2px rgba(74, 158, 255, 0.3);
}
</style>
