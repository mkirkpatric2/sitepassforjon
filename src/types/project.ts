/**
 * Project File Type Definitions
 *
 * Defines the .dialogproj format - the editor's internal project file.
 * Contains all data needed to reopen and continue editing a dialog.
 */

import type { DialogClip, ActorRegistry } from './dialog';
import type { EditorState } from './editor';
import { TAB_DEFAULT, TAB_COLORS } from './editor';

/** Asset category for organization */
export type AssetCategory = 'actor' | 'background' | 'textbox';

/**
 * Embedded asset in project file
 *
 * Textures are stored as base64 data URLs for portability.
 */
export interface ProjectAsset {
  /** Original filename */
  filename: string;
  /** Base64 data URL (e.g., "data:image/png;base64,...") */
  dataUrl: string;
  /** Image width in pixels */
  width: number;
  /** Image height in pixels */
  height: number;
  /** Asset category */
  category: AssetCategory;
  /** Folder within category (single-level, e.g., "secretSanta") */
  folder?: string;
}

/**
 * Complete project file structure (.dialogproj)
 *
 * Single portable file containing:
 * - Dialog content (clip)
 * - Actor definitions (registry)
 * - All textures (embedded as base64)
 * - Editor state (node positions, viewport, etc.)
 */
export interface DialogProject {
  /** Project format version */
  version: string;
  /** Creation timestamp (ISO 8601) */
  created: string;
  /** Last modified timestamp (ISO 8601) */
  modified: string;

  /** Dialog content */
  clip: DialogClip;

  /** Actor definitions used in this project */
  actorRegistry: ActorRegistry;

  /** Embedded assets (base64 encoded) */
  assets: ProjectAsset[];

  /** Editor state (node positions, viewport, etc.) */
  editorState: EditorState;

  /**
   * Lock flag for actors.json import
   *
   * Set to true when clip.json was imported without actors.json.
   * Prevents subsequent actors.json import to avoid sync issues.
   */
  actorImportLocked: boolean;
}

/** Current project format version */
export const PROJECT_VERSION = '1.0.0';

/**
 * Create a new empty project
 */
export function createEmptyProject(clipName: string = 'untitled'): DialogProject {
  const now = new Date().toISOString();

  return {
    version: PROJECT_VERSION,
    created: now,
    modified: now,
    clip: {
      name: clipName,
      startIndex: 0,
      lines: []
    },
    actorRegistry: {
      actors: {}
    },
    assets: [],
    editorState: {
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
    },
    actorImportLocked: false
  };
}

/**
 * Update project modified timestamp
 */
export function touchProject(project: DialogProject): void {
  project.modified = new Date().toISOString();
}

/**
 * Find an asset by filename
 */
export function findAsset(project: DialogProject, filename: string): ProjectAsset | undefined {
  return project.assets.find(a => a.filename === filename);
}

/**
 * Find assets by category
 */
export function findAssetsByCategory(project: DialogProject, category: AssetCategory): ProjectAsset[] {
  return project.assets.filter(a => a.category === category);
}
