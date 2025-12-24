/**
 * JSON Importer
 *
 * Parses game JSON files (clip.json, actors.json) into editor format.
 * Converts array indices to UUIDs for internal use.
 */

import type { DialogClip, DialogLine, ActorRegistry, ActorCommand, AnimationType, AnimationCommand } from '@/types';

/**
 * Raw clip format from game (indices instead of UUIDs)
 */
interface RawClip {
  name?: string;
  startIndex?: number;
  textboxTexture?: string;
  lines: RawLine[];
}

interface RawBackgroundCommand {
  image: string;
  transition?: string;
  duration?: number;
}

interface RawLine {
  speaker?: string;
  text: string;
  next?: number;
  choices?: string[];
  choiceTargets?: number[];
  actors?: RawActorCommand[];
  /** Background can be string (legacy) or object with transition settings */
  background?: string | RawBackgroundCommand;
}

interface RawAnimationCommand {
  type?: string;
  blocking?: boolean;
  duration?: number;
  degrees?: number;
  oscillations?: number;
  angle?: number;
  pivot?: [number, number];
  color?: [number, number, number];
  slamScale?: number;
  growRatio?: number;
}

interface RawActorCommand {
  id: string;
  action: string;
  x?: number;
  y?: number;
  transition?: string;
  duration?: number;
  scale?: number;
  texture?: string;
  // Modern field names (preferred by C++)
  startX?: number;
  startY?: number;
  endX?: number;
  endY?: number;
  // Legacy field names (fallback)
  slideFromX?: number;
  slideFromY?: number;
  slideToX?: number;
  slideToY?: number;
  aboveDialog?: boolean;
  animation?: RawAnimationCommand;
}

/**
 * Import result containing clip and extracted actor IDs
 */
export interface ImportResult {
  clip: DialogClip;
  /** Actor IDs referenced in the clip (for placeholder creation) */
  referencedActorIds: string[];
}

/**
 * Import clip.json into editor format
 *
 * Generates UUIDs for lines and converts index references to UUIDs.
 *
 * @param json - Raw JSON string from clip.json
 * @param clipName - Fallback name if not in JSON
 * @returns ImportResult with clip and referenced actor IDs
 */
export function importClipJson(json: string, clipName: string = 'imported'): ImportResult {
  let raw: RawClip;
  try {
    raw = JSON.parse(json) as RawClip;
  } catch {
    throw new Error('Invalid clip.json: malformed JSON');
  }

  // Generate UUIDs for all lines first
  const lineIds: string[] = raw.lines.map(() => crypto.randomUUID());

  // Track referenced actor IDs
  const actorIds = new Set<string>();

  // Convert lines
  const lines: DialogLine[] = raw.lines.map((rawLine, index) => {
    const line = convertLine(rawLine, index, lineIds, raw.lines.length);

    // Collect actor IDs
    if (line.actors) {
      for (const actor of line.actors) {
        actorIds.add(actor.id);
      }
    }

    return line;
  });

  const clip: DialogClip = {
    name: raw.name ?? clipName,
    startIndex: raw.startIndex ?? 0,
    textboxTexture: raw.textboxTexture,
    lines
  };

  return {
    clip,
    referencedActorIds: Array.from(actorIds)
  };
}

/**
 * Convert a raw line to editor format
 */
function convertLine(
  raw: RawLine,
  index: number,
  lineIds: string[],
  totalLines: number
): DialogLine {
  const lineId = lineIds[index] ?? crypto.randomUUID();

  const line: DialogLine = {
    id: lineId,
    speaker: raw.speaker ?? '',
    text: raw.text,
    nextId: null
  };

  // Convert next index to UUID
  if (raw.next !== undefined && raw.next >= 0 && raw.next < totalLines) {
    line.nextId = lineIds[raw.next] ?? null;
  }
  // next === -1 or undefined means end of dialog (nextId stays null)

  // Convert choices
  if (raw.choices && raw.choices.length > 0) {
    line.choices = [...raw.choices];

    // Convert choice targets to UUIDs
    if (raw.choiceTargets) {
      line.choiceTargetIds = raw.choiceTargets.map(targetIndex => {
        if (targetIndex >= 0 && targetIndex < totalLines) {
          return lineIds[targetIndex] ?? `invalid_target_${targetIndex}`;
        }
        // Invalid target - generate a placeholder UUID that won't resolve
        return `invalid_target_${targetIndex}`;
      });
    }
  }

  // Convert actor commands
  if (raw.actors && raw.actors.length > 0) {
    line.actors = raw.actors.map(convertActorCommand);
  }

  // Background - handle both legacy string and new object format
  if (raw.background) {
    if (typeof raw.background === 'string') {
      // Legacy format: just image filename, use defaults
      line.background = {
        image: raw.background,
        transition: 'fade',
        duration: 0.5
      };
    } else {
      // New format: object with transition settings
      line.background = {
        image: raw.background.image,
        transition: (raw.background.transition as 'instant' | 'fade') ?? 'fade',
        duration: raw.background.duration ?? 0.5
      };
    }
  }

  return line;
}

/**
 * Convert a raw actor command
 */
function convertActorCommand(raw: RawActorCommand): ActorCommand {
  const cmd: ActorCommand = {
    id: raw.id,
    action: raw.action as 'show' | 'hide' | 'move',
    x: raw.x ?? 0.5,
    y: raw.y ?? 0.5,
    transition: (raw.transition as 'instant' | 'fade' | 'slide') ?? 'instant',
    duration: raw.duration ?? 0.3,
    scale: raw.scale,
    texture: raw.texture,
    // Prefer modern field names (startX/startY/endX/endY) with legacy fallback
    slideFromX: raw.startX ?? raw.slideFromX,
    slideFromY: raw.startY ?? raw.slideFromY,
    slideToX: raw.endX ?? raw.slideToX,
    slideToY: raw.endY ?? raw.slideToY,
    aboveDialog: raw.aboveDialog
  };

  // Convert animation if present
  if (raw.animation && raw.animation.type && raw.animation.type !== 'none') {
    cmd.animation = convertAnimationCommand(raw.animation);
  }

  return cmd;
}

/**
 * Convert a raw animation command
 */
function convertAnimationCommand(raw: RawAnimationCommand): AnimationCommand {
  // Accept "color" as alias for "colorOverlay" (C++ accepts both)
  let type: AnimationType = 'none';
  if (raw.type === 'color' || raw.type === 'colorOverlay') {
    type = 'colorOverlay';
  } else if (['none', 'shake', 'wiggle', 'rotate', 'slam'].includes(raw.type ?? '')) {
    type = raw.type as AnimationType;
  }

  const anim: AnimationCommand = {
    type,
    blocking: raw.blocking ?? false,
    duration: raw.duration
  };

  // Type-specific params
  if (raw.degrees !== undefined) anim.degrees = raw.degrees;
  if (raw.oscillations !== undefined) anim.oscillations = raw.oscillations;
  if (raw.angle !== undefined) anim.angle = raw.angle;
  if (raw.pivot !== undefined) anim.pivot = raw.pivot;
  if (raw.color !== undefined) anim.color = raw.color;
  if (raw.slamScale !== undefined) anim.slamScale = raw.slamScale;
  if (raw.growRatio !== undefined) anim.growRatio = raw.growRatio;

  return anim;
}

/**
 * Import actors.json
 *
 * @param json - Raw JSON string from actors.json
 * @returns ActorRegistry
 */
export function importActorsJson(json: string): ActorRegistry {
  let raw: ActorRegistry;
  try {
    raw = JSON.parse(json) as ActorRegistry;
  } catch {
    throw new Error('Invalid actors.json: malformed JSON');
  }

  // Validate structure
  if (!raw.actors || typeof raw.actors !== 'object') {
    throw new Error('Invalid actors.json: missing "actors" object');
  }

  return raw;
}

/**
 * Validate that a file is clip.json (case-sensitive)
 */
export function isValidClipFilename(filename: string): boolean {
  return filename === 'clip.json';
}

/**
 * Validate that a file is actors.json (case-sensitive)
 */
export function isValidActorsFilename(filename: string): boolean {
  return filename === 'actors.json';
}

/**
 * Create placeholder actors for IDs that weren't in actors.json
 *
 * @param actorIds - List of actor IDs
 * @param existingRegistry - Registry that may already have some actors
 * @returns Updated registry with placeholders for missing actors
 */
export function createPlaceholderActors(
  actorIds: string[],
  existingRegistry: ActorRegistry = { actors: {} }
): ActorRegistry {
  const registry = { actors: { ...existingRegistry.actors } };

  for (const id of actorIds) {
    if (!registry.actors[id]) {
      // Create placeholder - blank quad, no texture
      registry.actors[id] = {
        texture: '', // Empty = no rendered sprite (blank quad)
        scale: 1.0
      };
    }
  }

  return registry;
}
