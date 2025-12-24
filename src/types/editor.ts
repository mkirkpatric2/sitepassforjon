/**
 * Editor State Type Definitions
 *
 * Types for managing the editor's UI state, selection, and preview.
 */

import type { TransitionType, BackgroundTransitionType, AnimationType, AnimationCommand } from './dialog';

/** Special tab ID for "Show All" view */
export const TAB_SHOW_ALL = '__show_all__';

/** Default tab ID */
export const TAB_DEFAULT = '__default__';

/** Special tab ID for "Boxed All" aggregated view */
export const TAB_BOXED_ALL = '__boxed_all__';

/** Special tab ID for "Hybrid" view (main tree + boxes for other tabs) */
export const TAB_HYBRID = '__hybrid__';

/** Predefined tab colors for Show-All view */
export const TAB_COLORS = [
  '#3b82f6', // blue
  '#22c55e', // green
  '#a855f7', // purple
  '#f97316', // orange
  '#ec4899', // pink
  '#14b8a6', // teal
  '#eab308', // yellow
  '#ef4444', // red
] as const;

/**
 * Tab definition for visual organization
 */
export interface TabDefinition {
  /** Unique tab ID (UUID or predefined constant) */
  id: string;
  /** Display name */
  name: string;
  /** Display order (lower = more left) */
  order: number;
  /** Color for Show-All view borders (hex) */
  color: string;
}

/**
 * Data for a tab box node in boxed-all view
 */
export interface TabBoxNodeData {
  tabId: string;
  tabName: string;
  tabColor: string;
  nodeCount: number;
  incomingCount: number;
  outgoingCount: number;
}

/**
 * Aggregated cross-tab connection for boxed-all view
 */
export interface CrossTabConnection {
  sourceTabId: string;
  targetTabId: string;
  connectionCount: number;
}

/**
 * Individual cross-tab connection for hybrid view (not aggregated)
 */
export interface DetailedCrossTabConnection {
  sourceNodeId: string;
  sourceTabId: string;
  targetNodeId: string;
  targetTabId: string;
  connectionType: 'next' | `choice-${number}`;
}

/**
 * Data for tab boxes in hybrid view with main-connection details
 */
export interface HybridTabBoxData extends TabBoxNodeData {
  /** Node IDs in main tab that this box connects TO (box is source) */
  outgoingToMain: string[];
  /** Node IDs in main tab that connect TO this box (box is target) */
  incomingFromMain: string[];
}

/** Layout mode for hybrid view */
export type HybridLayoutMode = 'freeform' | 'left-column';

/** What type of element is currently selected */
export type SelectionType = 'line' | 'actor' | 'choice' | 'inherited-actor' | 'none';

/**
 * Current selection state in the editor
 */
export interface SelectionState {
  /** Type of selected element */
  type: SelectionType;
  /** Selected line UUID (null if none) */
  lineId: string | null;
  /** Index within line.actors array (null if not selecting actor) */
  actorIndex: number | null;
  /** Index within line.choices array (null if not selecting choice) */
  choiceIndex: number | null;
  /** Actor ID when selecting inherited actor (null otherwise) */
  inheritedActorId?: string;
}

/**
 * Editor UI layout state
 */
export interface EditorUIState {
  /** Left panel (asset pane) width in pixels */
  leftPanelWidth: number;
  /** Left panel split ratio (0-1, where 0.5 = 50% assets, 50% scene actors) */
  leftPanelSplitRatio: number;
  /** Right panel (properties) width in pixels */
  rightPanelWidth: number;
  /** Bottom panel (preview) height in pixels */
  previewHeight: number;
  /** Show grid overlay in preview */
  showGrid: boolean;
  /** Snap actor positions to grid */
  snapToGrid: boolean;
  /** Grid size in normalized units (e.g., 0.1 = 10% increments) */
  gridSize: number;
}

/**
 * Runtime state of an actor in preview
 * x,y represents the top-left corner of the sprite (normalized 0-1)
 */
export interface ActorPreviewState {
  /** Actor ID from registry */
  actorId: string;
  /** Current X position - top-left corner (normalized 0-1) */
  x: number;
  /** Current Y position - top-left corner (normalized 0-1) */
  y: number;
  /** Current scale */
  scale: number;
  /** Current opacity (for fade transitions) */
  opacity: number;
  /** Texture filename being used */
  texture: string;
  /** Render above dialog box */
  aboveDialog: boolean;
}

/**
 * Preview playback state
 */
export interface PreviewState {
  /** Current line index being previewed */
  currentLineIndex: number;
  /** Current background image filename (null if none) */
  currentBackground: string | null;
  /** Map of visible actors (keyed by actor ID) */
  visibleActors: Map<string, ActorPreviewState>;
}

/**
 * Editor state saved in project file
 */
export interface EditorState {
  /** Vue Flow node positions keyed by line UUID */
  nodePositions: Record<string, { x: number; y: number }>;
  /** Vue Flow node dimensions keyed by line UUID */
  nodeDimensions: Record<string, { width: number; height: number }>;
  /** Preview viewport dimensions */
  viewport: { width: number; height: number };
  /** Vue Flow pan and zoom state */
  treeViewport: { x: number; y: number; zoom: number };
  /** Tab definitions keyed by tab ID */
  tabs: Record<string, TabDefinition>;
  /** Node-to-tab assignments (node UUID -> tab ID) */
  nodeTabAssignments: Record<string, string>;
  /** Per-tab viewport state */
  tabViewports: Record<string, { x: number; y: number; zoom: number }>;
  /** Hybrid view box positions (tab ID -> position) */
  hybridBoxPositions?: Record<string, { x: number; y: number }>;
  /** Hybrid view layout mode */
  hybridLayoutMode?: HybridLayoutMode;
}

/**
 * Create default selection state (nothing selected)
 */
export function createEmptySelection(): SelectionState {
  return {
    type: 'none',
    lineId: null,
    actorIndex: null,
    choiceIndex: null
  };
}

/**
 * Create default UI state
 */
export function createDefaultUIState(): EditorUIState {
  return {
    leftPanelWidth: 200,
    leftPanelSplitRatio: 0.5,
    rightPanelWidth: 240,
    previewHeight: 280,
    showGrid: true,
    snapToGrid: false,
    gridSize: 0.1
  };
}

/**
 * Create default preview state
 */
export function createDefaultPreviewState(): PreviewState {
  return {
    currentLineIndex: 0,
    currentBackground: null,
    visibleActors: new Map()
  };
}

/**
 * Create default editor state for project file
 */
export function createDefaultEditorState(): EditorState {
  return {
    nodePositions: {},
    nodeDimensions: {},
    viewport: { width: 900, height: 900 },
    treeViewport: { x: 0, y: 0, zoom: 1 },
    tabs: {
      [TAB_DEFAULT]: {
        id: TAB_DEFAULT,
        name: 'Main',
        order: 0,
        color: TAB_COLORS[0]
      }
    },
    nodeTabAssignments: {},
    tabViewports: {}
  };
}

/**
 * Animation state for a single actor
 */
export interface ActorAnimationState {
  actorId: string;
  x: number;
  y: number;
  opacity: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  startOpacity: number;
  targetOpacity: number;
  transitionProgress: number;
  transitionDuration: number;
  transitionType: TransitionType;
  isAnimating: boolean;
  // Effect animation state (played after transition)
  effectType: AnimationType;
  effectProgress: number;
  effectDuration: number;
  effectParams: AnimationCommand | null;
  isEffectAnimating: boolean;
  // Computed visual properties from effect animation
  baseRotation: number;  // Persistent rotation set by Rotate animation
  rotation: number;
  scale: number;
  colorTint: [number, number, number, number] | null;
}

/**
 * Animation state for background crossfade
 */
export interface BackgroundAnimationState {
  oldImage: string | null;
  newImage: string;
  opacity: number;
  transitionProgress: number;
  transitionDuration: number;
  transitionType: BackgroundTransitionType;
  isAnimating: boolean;
}

/**
 * Drag state for actor positioning
 */
export interface DragState {
  actorId: string;
  startMouseX: number;
  startMouseY: number;
  startActorX: number;
  startActorY: number;
}
