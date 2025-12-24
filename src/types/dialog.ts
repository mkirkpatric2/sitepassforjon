/**
 * Dialog System Type Definitions
 *
 * These types mirror the C++ dialog system structures and define the
 * internal editor format. On export, UUIDs are converted to array indices.
 *
 * Reference: src/Scenes/Dialog/DialogClip.h
 */

/** Transition animation types for actors */
export type TransitionType = 'instant' | 'fade' | 'slide';

/** Effect animation types for actors (played after transition) */
export type AnimationType = 'none' | 'shake' | 'wiggle' | 'rotate' | 'colorOverlay' | 'slam';

/**
 * Animation effect command - defines post-transition animation effects
 * These play after the actor's transition (show/hide/move) completes
 */
export interface AnimationCommand {
  /** Animation type */
  type: AnimationType;
  /** Block dialog advancement during animation (default: false) */
  blocking?: boolean;
  /** Animation duration in seconds (defaults vary by type) */
  duration?: number;
  /** Rotation amplitude in degrees (shake/wiggle) */
  degrees?: number;
  /** Number of oscillations (shake/wiggle) */
  oscillations?: number;
  /** Target rotation angle in degrees (rotate) */
  angle?: number;
  /** Rotation pivot point [x, y] normalized 0-1 (rotate) */
  pivot?: [number, number];
  /** RGB or RGBA color 0-1 (colorOverlay). Alpha controls blend strength. */
  color?: [number, number, number] | [number, number, number, number];
  /** If false (default), color returns to original after animation (flash effect) */
  persist?: boolean;
  /** Max scale multiplier (slam) */
  slamScale?: number;
  /** Portion of duration for grow phase 0-1 (slam) */
  growRatio?: number;
}

/** Transition types for backgrounds (slide not supported) */
export type BackgroundTransitionType = 'instant' | 'fade';

/**
 * Background command - controls background image transitions
 *
 * Backgrounds render behind actors at z=-0.5
 * Supports crossfade transitions between images
 */
export interface BackgroundCommand {
  /** Image filename in Dialog/Backgrounds/ */
  image: string;
  /** Transition type (default: 'fade') */
  transition: BackgroundTransitionType;
  /** Transition duration in seconds (default: 0.5) */
  duration: number;
}

/** Actor command actions */
export type ActorAction = 'show' | 'hide' | 'move';

/**
 * Actor command - controls actor sprite display on a dialog line
 *
 * Coordinates use normalized 0-1 system:
 * - Origin: top-left of screen (0, 0)
 * - X increases rightward, Y increases downward
 * - x,y specifies the TOP-LEFT corner of the actor sprite
 */
export interface ActorCommand {
  /** Actor ID - must match an entry in ActorRegistry */
  id: string;
  /** Action to perform */
  action: ActorAction;
  /** X position - top-left corner (normalized 0-1) */
  x: number;
  /** Y position - top-left corner (normalized 0-1) */
  y: number;
  /** Transition animation type */
  transition: TransitionType;
  /** Transition duration in seconds */
  duration: number;
  /** Scale override (undefined = use registry default) */
  scale?: number;
  /** Texture filename override (undefined = use registry default) */
  texture?: string;
  /** Custom slide origin X (for slide transition) */
  slideFromX?: number;
  /** Custom slide origin Y (for slide transition) */
  slideFromY?: number;
  /** Custom slide destination X (for hide with slide) */
  slideToX?: number;
  /** Custom slide destination Y (for hide with slide) */
  slideToY?: number;
  /** Render above dialog box (rare, default false) */
  aboveDialog?: boolean;
  /** Effect animation to play after transition completes */
  animation?: AnimationCommand;
}

/**
 * Dialog line - single unit of dialog content
 *
 * Internally uses UUIDs for linking (nextId, choiceTargetIds).
 * On export, these are resolved to array indices.
 */
export interface DialogLine {
  /** Unique identifier (UUID) - stable across edits, editor-only */
  id: string;
  /** Speaker name displayed above text (empty for narrator) */
  speaker: string;
  /** Dialog text content */
  text: string;
  /** UUID of next line (null = end of dialog) - converted to index on export */
  nextId: string | null;
  /** Choice button labels (for branching) */
  choices?: string[];
  /** UUIDs of target lines for each choice (null = no target) - converted to indices on export */
  choiceTargetIds?: (string | null)[];
  /** Actor commands to execute on this line */
  actors?: ActorCommand[];
  /** Background command with transition settings */
  background?: BackgroundCommand;
}

/**
 * Create a new background command with defaults
 */
export function createBackgroundCommand(image: string, overrides?: Partial<BackgroundCommand>): BackgroundCommand {
  return {
    image,
    transition: 'fade',
    duration: 0.5,
    ...overrides
  };
}

/**
 * Dialog clip - complete dialog unit
 *
 * Exported to: assets/Dialog/Clips/<name>/clip.json
 */
export interface DialogClip {
  /** Clip identifier (also used as folder name) */
  name: string;
  /** Starting line index (usually 0) */
  startIndex: number;
  /** Custom textbox texture filename (omit for default) */
  textboxTexture?: string;
  /** Array of dialog lines */
  lines: DialogLine[];
}

/**
 * Actor definition in registry
 */
export interface ActorDefinition {
  /** Texture filename in Dialog/Actors/ */
  texture: string;
  /** Default scale multiplier */
  scale: number;
}

/**
 * Actor registry - defines available actors
 *
 * Exported to: assets/Dialog/Actors/actors.json
 */
export interface ActorRegistry {
  /** Map of actor ID to definition */
  actors: Record<string, ActorDefinition>;
}

/**
 * Texture entry within an actor group
 */
export interface ActorGroupTexture {
  /** Texture filename in Dialog/Actors/ */
  filename: string;
  /** Scale override (undefined = use group default) */
  scale?: number;
}

/**
 * Actor group - groups multiple textures under a single actor name.
 * On export, each texture becomes a separate ActorDefinition.
 */
export interface ActorGroup {
  /** Base name (e.g., "Bat") */
  name: string;
  /** Map of texture key to texture data */
  textures: Record<string, ActorGroupTexture>;
  /** Default scale for all textures */
  defaultScale: number;
}

/**
 * Actor group registry - editor's internal format
 */
export interface ActorGroupRegistry {
  /** Map of group name to group definition */
  groups: Record<string, ActorGroup>;
}

/**
 * Create a new empty actor group
 */
export function createActorGroup(name: string, defaultScale: number = 1.0): ActorGroup {
  return { name, textures: {}, defaultScale };
}

/**
 * Create a new empty dialog line with generated UUID
 */
export function createDialogLine(overrides?: Partial<DialogLine>): DialogLine {
  return {
    id: crypto.randomUUID(),
    speaker: '',
    text: '',
    nextId: null,
    ...overrides
  };
}

/**
 * Get default transition for an action type
 */
function getDefaultTransition(action: ActorAction): TransitionType {
  return action === 'hide' ? 'instant' : 'slide';
}

/**
 * Create a new empty actor command with defaults
 */
export function createActorCommand(actorId: string, overrides?: Partial<ActorCommand>): ActorCommand {
  const action = overrides?.action ?? 'show';
  const defaultTransition = getDefaultTransition(action);

  return {
    id: actorId,
    action: 'show',
    x: 0.5,
    y: 0.5,
    duration: 0.3,
    ...overrides,
    transition: overrides?.transition ?? defaultTransition,
  };
}

/**
 * Create a new empty dialog clip
 */
export function createDialogClip(name: string): DialogClip {
  return {
    name,
    startIndex: 0,
    lines: []
  };
}

/** Default values for each animation type */
const ANIMATION_DEFAULTS: Record<AnimationType, Partial<AnimationCommand>> = {
  none: {},
  shake: { degrees: 5, oscillations: 3, duration: 0.3 },
  wiggle: { degrees: 20, oscillations: 2, duration: 0.8 },
  rotate: { angle: 45, pivot: [0.5, 0.5], duration: 0.3 },
  colorOverlay: { color: [1, 0, 0, 1], duration: 0.3, persist: false },
  slam: { slamScale: 1.3, growRatio: 0.7, duration: 0.3 }
};

/**
 * Create a new animation command with type-appropriate defaults
 */
export function createAnimationCommand(type: AnimationType): AnimationCommand {
  return { type, blocking: false, ...ANIMATION_DEFAULTS[type] };
}

/**
 * Get the default duration for an animation type
 */
export function getAnimationDefaultDuration(type: AnimationType): number {
  return ANIMATION_DEFAULTS[type]?.duration ?? 0.3;
}
