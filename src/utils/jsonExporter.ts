/**
 * JSON Exporter
 *
 * Generates game-compatible JSON files from editor data.
 * Converts UUIDs to array indices on export.
 */

import type { DialogClip, DialogLine, ActorRegistry, ActorCommand, ActorGroupRegistry, AnimationCommand } from '@/types';

/**
 * Exported clip format (indices instead of UUIDs)
 */
interface ExportedClip {
  name: string;
  startIndex: number;
  textboxTexture?: string;
  lines: ExportedLine[];
}

interface ExportedBackgroundCommand {
  image: string;
  transition: string;
  duration: number;
}

interface ExportedLine {
  speaker?: string;
  text: string;
  next?: number;
  choices?: string[];
  choiceTargets?: number[];
  actors?: ExportedActorCommand[];
  background?: ExportedBackgroundCommand;
}

interface ExportedAnimationCommand {
  type: string;
  blocking?: boolean;
  duration?: number;
  degrees?: number;
  oscillations?: number;
  angle?: number;
  pivot?: [number, number];
  color?: [number, number, number] | [number, number, number, number];
  persist?: boolean;
  slamScale?: number;
  growRatio?: number;
}

interface ExportedActorCommand {
  id: string;
  action: string;
  x?: number;
  y?: number;
  transition: string;
  duration: number;
  scale?: number;
  texture?: string;
  startX?: number;
  startY?: number;
  endX?: number;
  endY?: number;
  aboveDialog?: boolean;
  animation?: ExportedAnimationCommand;
}

/**
 * Export clip to game-compatible JSON format
 *
 * @param clip - Editor clip with UUID references
 * @param textboxFilename - Renamed textbox filename (tb_<clipname>.png) or undefined
 * @returns JSON string for clip.json
 */
export function exportClipJson(clip: DialogClip, textboxFilename?: string): string {
  // Build UUID to index map
  const idToIndex = new Map<string, number>();
  clip.lines.forEach((line, index) => {
    idToIndex.set(line.id, index);
  });

  const exported: ExportedClip = {
    name: clip.name,
    startIndex: clip.startIndex,
    lines: clip.lines.map(line => exportLine(line, idToIndex))
  };

  // Add textbox if set
  if (textboxFilename) {
    exported.textboxTexture = textboxFilename;
  }

  return JSON.stringify(exported, null, 2);
}

/**
 * Export a single line, converting UUIDs to indices
 */
function exportLine(line: DialogLine, idToIndex: Map<string, number>): ExportedLine {
  const exported: ExportedLine = {
    text: line.text
  };

  // Speaker (omit if empty)
  if (line.speaker && line.speaker.trim() !== '') {
    exported.speaker = line.speaker;
  }

  // Next line (convert UUID to index, -1 for end)
  if (line.nextId !== null) {
    const nextIndex = idToIndex.get(line.nextId);
    exported.next = nextIndex !== undefined ? nextIndex : -1;
  } else if (!line.choices || line.choices.length === 0) {
    // No next and no choices = end of dialog
    exported.next = -1;
  }

  // Choices (convert target UUIDs to indices)
  if (line.choices && line.choices.length > 0) {
    exported.choices = [...line.choices];
    exported.choiceTargets = line.choiceTargetIds?.map(id => {
      if (!id) return -1;
      const index = idToIndex.get(id);
      return index !== undefined ? index : -1;
    }) ?? [];
  }

  // Actor commands
  if (line.actors && line.actors.length > 0) {
    exported.actors = line.actors.map(exportActorCommand);
  }

  // Background
  if (line.background) {
    exported.background = line.background;
  }

  return exported;
}

/**
 * Export an actor command
 */
function exportActorCommand(cmd: ActorCommand): ExportedActorCommand {
  const exported: ExportedActorCommand = {
    id: cmd.id,
    action: cmd.action,
    transition: cmd.transition,
    duration: cmd.duration
  };

  // Position (always include for all action types)
  exported.x = cmd.x;
  exported.y = cmd.y;

  // Optional fields (only include if set)
  if (cmd.scale !== undefined) exported.scale = cmd.scale;
  if (cmd.texture) exported.texture = cmd.texture;
  // Use modern field names (startX/startY/endX/endY) instead of legacy
  if (cmd.slideFromX !== undefined) exported.startX = cmd.slideFromX;
  if (cmd.slideFromY !== undefined) exported.startY = cmd.slideFromY;
  if (cmd.slideToX !== undefined) exported.endX = cmd.slideToX;
  if (cmd.slideToY !== undefined) exported.endY = cmd.slideToY;
  if (cmd.aboveDialog) exported.aboveDialog = true;

  // Animation effect (only include if type is not 'none')
  if (cmd.animation && cmd.animation.type !== 'none') {
    exported.animation = exportAnimationCommand(cmd.animation);
  }

  return exported;
}

/**
 * Export an animation command (only include non-default values)
 */
function exportAnimationCommand(anim: AnimationCommand): ExportedAnimationCommand {
  const exported: ExportedAnimationCommand = {
    type: anim.type
  };

  // Only include non-default values
  if (anim.blocking) exported.blocking = true;
  if (anim.duration !== undefined) exported.duration = anim.duration;

  // Type-specific params
  switch (anim.type) {
    case 'shake':
    case 'wiggle':
      if (anim.degrees !== undefined) exported.degrees = anim.degrees;
      if (anim.oscillations !== undefined) exported.oscillations = anim.oscillations;
      break;
    case 'rotate':
      if (anim.angle !== undefined) exported.angle = anim.angle;
      if (anim.pivot !== undefined) exported.pivot = anim.pivot;
      break;
    case 'colorOverlay':
      if (anim.color !== undefined) {
        // Export as RGB if alpha is 1.0 (default), RGBA otherwise
        const alpha = anim.color.length === 4 ? anim.color[3] : 1.0;
        if (alpha === 1.0) {
          exported.color = [anim.color[0], anim.color[1], anim.color[2]];
        } else {
          exported.color = [anim.color[0], anim.color[1], anim.color[2], alpha];
        }
      }
      // Only export persist if true (false is the default)
      if (anim.persist) exported.persist = true;
      break;
    case 'slam':
      if (anim.slamScale !== undefined) exported.slamScale = anim.slamScale;
      if (anim.growRatio !== undefined) exported.growRatio = anim.growRatio;
      break;
  }

  return exported;
}

/**
 * Export actor registry to JSON
 *
 * @param registry - Actor registry
 * @returns JSON string for actors.json
 */
export function exportActorsJson(registry: ActorRegistry): string {
  return JSON.stringify(registry, null, 2);
}

/**
 * Export actor group registry to game-compatible actors.json
 * Flattens groups to individual actor definitions using texture key as actor ID.
 */
export function exportActorsJsonFromGroups(registry: ActorGroupRegistry): string {
  const actors: Record<string, { texture: string; scale: number }> = {};

  for (const [, group] of Object.entries(registry.groups)) {
    for (const [key, tex] of Object.entries(group.textures)) {
      actors[key] = {
        texture: tex.filename,
        scale: tex.scale ?? group.defaultScale
      };
    }
  }

  return JSON.stringify({ actors }, null, 2);
}

/**
 * Generate textbox filename for export
 *
 * @param clipName - Clip name
 * @returns Renamed textbox filename (tb_<clipname>.png)
 */
export function generateTextboxFilename(clipName: string): string {
  // Sanitize clip name for filename
  const sanitized = clipName.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `tb_${sanitized}.png`;
}
