/**
 * Project Store
 *
 * Manages project file operations: save, load, export.
 * Handles .dialogproj files and ZIP export.
 */

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import JSZip from 'jszip';
import type { DialogProject, DialogLine } from '@/types';
import type { ValidationIssue } from '@/utils/validation';
import { createEmptyProject, PROJECT_VERSION, TAB_DEFAULT, TAB_COLORS } from '@/types';
import { useDialogStore } from './dialogStore';
import { useAssetStore } from './assetStore';
import { importClipJson, importActorsJson, createPlaceholderActors } from '@/utils/jsonImporter';
import { exportClipJson, exportActorsJson, generateTextboxFilename } from '@/utils/jsonExporter';
import { validateClip } from '@/utils/validation';

/** Export result type */
export interface ExportResult {
  success: boolean;
  errors: string[];
}

export const useProjectStore = defineStore('project', () => {
  // ============================================
  // State
  // ============================================

  /** Current project */
  const project = ref<DialogProject>(createEmptyProject());

  /** Has unsaved changes */
  const isDirty = ref(false);

  /** Last saved timestamp */
  const lastSaved = ref<Date | null>(null);

  /**
   * Actor import locked flag
   * True when clip.json was imported without actors.json
   */
  const actorImportLocked = computed(() => project.value.actorImportLocked);

  // ============================================
  // Getters
  // ============================================

  /** Project name (from clip) */
  const projectName = computed(() => project.value.clip.name);

  // ============================================
  // Actions - Project Management
  // ============================================

  /**
   * Create a new empty project
   */
  function newProject(clipName: string = 'untitled'): void {
    project.value = createEmptyProject(clipName);
    isDirty.value = false;
    lastSaved.value = null;

    // Sync to dialog store
    const dialogStore = useDialogStore();
    dialogStore.loadClip(project.value.clip);
    dialogStore.loadRegistry(project.value.actorRegistry);

    // Clear assets
    const assetStore = useAssetStore();
    assetStore.clear();
  }

  /**
   * Mark project as modified
   */
  function markDirty(): void {
    isDirty.value = true;
    project.value.modified = new Date().toISOString();
  }

  /**
   * Mark project as saved
   */
  function markSaved(): void {
    isDirty.value = false;
    lastSaved.value = new Date();
  }

  // ============================================
  // Actions - File Operations (Phase 7)
  // ============================================

  /**
   * Save project as .dialogproj file (browser download)
   *
   * TODO: Phase 7 implementation
   */
  async function saveProject(): Promise<void> {
    // Sync current state to project
    const dialogStore = useDialogStore();
    const assetStore = useAssetStore();

    project.value.clip = dialogStore.clip;
    project.value.actorRegistry = dialogStore.actorRegistry;
    project.value.assets = assetStore.getAllAssets();
    project.value.modified = new Date().toISOString();

    // Create and download file
    const json = JSON.stringify(project.value, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.value.clip.name}.dialogproj`;
    a.click();

    URL.revokeObjectURL(url);
    markSaved();
  }

  /**
   * Open project from .dialogproj file
   *
   * TODO: Phase 7 implementation
   */
  async function openProject(file: File): Promise<void> {
    const text = await file.text();
    let loaded: DialogProject;
    try {
      loaded = JSON.parse(text) as DialogProject;
    } catch {
      throw new Error('Invalid project file: malformed JSON');
    }

    // Version check
    if (loaded.version !== PROJECT_VERSION) {
      console.warn(`Project version mismatch: ${loaded.version} vs ${PROJECT_VERSION}`);
    }

    // Migrate older projects to include tab data
    migrateEditorState(loaded);

    project.value = loaded;

    // Sync to stores
    const dialogStore = useDialogStore();
    dialogStore.loadClip(loaded.clip);
    dialogStore.loadRegistry(loaded.actorRegistry);

    const assetStore = useAssetStore();
    assetStore.loadAssets(loaded.assets);

    isDirty.value = false;
    lastSaved.value = null;
  }

  /**
   * Import from JSON files (clip.json and/or actors.json)
   *
   * @param clipFile - clip.json file (optional)
   * @param actorsFile - actors.json file (optional)
   */
  async function importFromJson(clipFile: File | null, actorsFile: File | null): Promise<void> {
    const dialogStore = useDialogStore();
    const assetStore = useAssetStore();

    if (!clipFile && !actorsFile) {
      throw new Error('At least one file must be provided');
    }

    // Load actors.json first if provided
    if (actorsFile) {
      const actorsJson = await actorsFile.text();
      const registry = importActorsJson(actorsJson);
      dialogStore.loadRegistry(registry);
    }

    // Load clip.json
    if (clipFile) {
      const clipJson = await clipFile.text();
      const result = importClipJson(clipJson);

      // If no actors.json was provided, create placeholders and lock import
      if (!actorsFile) {
        const placeholderRegistry = createPlaceholderActors(result.referencedActorIds);
        dialogStore.loadRegistry(placeholderRegistry);
        lockActorImport();
      } else {
        // Ensure all referenced actors exist (add placeholders for missing)
        const existingRegistry = dialogStore.actorRegistry;
        const updatedRegistry = createPlaceholderActors(result.referencedActorIds, existingRegistry);
        dialogStore.loadRegistry(updatedRegistry);
      }

      dialogStore.loadClip(result.clip);

      // Update project
      project.value.clip = result.clip;
      project.value.actorRegistry = dialogStore.actorRegistry;
    } else if (actorsFile) {
      // actors.json only - just updates the registry for future clips
      project.value.actorRegistry = dialogStore.actorRegistry;
    }

    // Clear assets (imported clips don't have embedded textures)
    assetStore.clear();
    project.value.assets = [];

    isDirty.value = true;
    project.value.modified = new Date().toISOString();
  }

  /**
   * Export as ZIP file for game
   *
   * Creates a ZIP with proper folder structure:
   * - Dialog/Clips/<name>/clip.json
   * - Dialog/Clips/<name>/tb_<name>.png (if textbox set)
   * - Dialog/Actors/actors.json
   * - Dialog/Actors/*.png
   * - Dialog/Backgrounds/*.png
   */
  async function exportToGame(): Promise<ExportResult> {
    const dialogStore = useDialogStore();
    const assetStore = useAssetStore();

    // Create asset checker function
    const assetChecker = (filename: string) => !!assetStore.getAsset(filename);

    // Validate before export (including texture availability check)
    const validation = validateClip(dialogStore.clip, dialogStore.actorRegistry, assetChecker);
    if (!validation.valid) {
      const errors = validation.issues
        .filter(i => i.severity === 'error')
        .map(i => formatIssueWithLineNumber(i, dialogStore.clip.lines));
      return { success: false, errors };
    }

    // Check for empty dialog
    if (dialogStore.lineCount === 0) {
      return { success: false, errors: ['Dialog has no lines'] };
    }

    const clipName = dialogStore.clip.name || 'untitled';
    const zip = new JSZip();

    // Generate textbox filename if set
    let textboxFilename: string | undefined;
    if (dialogStore.clip.textboxTexture) {
      textboxFilename = generateTextboxFilename(clipName);
    }

    // Export clip.json
    const clipJson = exportClipJson(dialogStore.clip, textboxFilename);
    zip.file(`Dialog/Clips/${clipName}/clip.json`, clipJson);

    // Export textbox if set
    if (dialogStore.clip.textboxTexture && textboxFilename) {
      const textboxAsset = assetStore.getAsset(dialogStore.clip.textboxTexture);
      if (textboxAsset) {
        const textboxData = dataUrlToBlob(textboxAsset.dataUrl);
        zip.file(`Dialog/Clips/${clipName}/${textboxFilename}`, textboxData);
      }
    }

    // Collect used assets
    const usedBackgrounds = new Set<string>();
    const usedActorIds = new Set<string>();

    for (const line of dialogStore.clip.lines) {
      if (line.background?.image) {
        usedBackgrounds.add(line.background.image);
      }
      if (line.actors) {
        for (const actor of line.actors) {
          usedActorIds.add(actor.id);
        }
      }
    }

    // Export backgrounds (preserve folder structure)
    for (const bgFilename of usedBackgrounds) {
      const bgAsset = assetStore.getAsset(bgFilename);
      if (bgAsset) {
        const bgData = dataUrlToBlob(bgAsset.dataUrl);
        const exportPath = bgAsset.folder
          ? `Dialog/Backgrounds/${bgAsset.folder}/${bgFilename}`
          : `Dialog/Backgrounds/${bgFilename}`;
        zip.file(exportPath, bgData);
      }
    }

    // Build actor registry with only used actors
    const usedRegistry = { actors: {} as Record<string, { texture: string; scale: number }> };
    for (const actorId of usedActorIds) {
      const actorDef = dialogStore.actorRegistry.actors[actorId];
      if (actorDef) {
        usedRegistry.actors[actorId] = actorDef;

        // Export actor texture (preserve folder structure)
        if (actorDef.texture) {
          const actorAsset = assetStore.getAsset(actorDef.texture);
          if (actorAsset) {
            const actorData = dataUrlToBlob(actorAsset.dataUrl);
            const exportPath = actorAsset.folder
              ? `Dialog/Actors/${actorAsset.folder}/${actorDef.texture}`
              : `Dialog/Actors/${actorDef.texture}`;
            zip.file(exportPath, actorData);
          }
        }
      }
    }

    // Export actors.json
    const actorsJson = exportActorsJson(usedRegistry);
    zip.file(`Dialog/Actors/actors.json`, actorsJson);

    // Generate and download ZIP
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `${clipName}_export.zip`;
    a.click();

    URL.revokeObjectURL(url);

    return { success: true, errors: [] };
  }

  /**
   * Export clip.json only (no assets)
   */
  async function exportClipJsonOnly(): Promise<ExportResult> {
    const dialogStore = useDialogStore();
    const assetStore = useAssetStore();

    // Validate before export
    const assetChecker = (filename: string) => !!assetStore.getAsset(filename);
    const validation = validateClip(dialogStore.clip, dialogStore.actorRegistry, assetChecker);
    if (!validation.valid) {
      const errors = validation.issues
        .filter(i => i.severity === 'error')
        .map(i => formatIssueWithLineNumber(i, dialogStore.clip.lines));
      return { success: false, errors };
    }

    // Check for empty dialog
    if (dialogStore.lineCount === 0) {
      return { success: false, errors: ['Dialog has no lines'] };
    }

    // Generate clip.json content (no textbox filename for clip-only export)
    const jsonString = exportClipJson(dialogStore.clip);

    // Download as raw JSON file
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'clip.json';
    a.click();
    URL.revokeObjectURL(url);

    return { success: true, errors: [] };
  }

  /**
   * Lock actor import (called when clip.json imported without actors.json)
   */
  function lockActorImport(): void {
    project.value.actorImportLocked = true;
  }

  return {
    // State
    project,
    isDirty,
    lastSaved,
    actorImportLocked,

    // Getters
    projectName,

    // Actions
    newProject,
    markDirty,
    markSaved,
    saveProject,
    openProject,
    importFromJson,
    exportToGame,
    exportClipJsonOnly,
    lockActorImport
  };
});

// ============================================
// Helper Functions
// ============================================

/**
 * Convert a data URL to a Blob
 * @throws Error if data URL format is invalid
 */
function dataUrlToBlob(dataUrl: string): Blob {
  // Proper RFC 2397 data URL parsing
  const matches = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!matches) {
    throw new Error('Invalid data URL format');
  }
  const mime = matches[1]!;
  const base64 = matches[2]!;
  const bstr = atob(base64);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
}

/** Format validation issue with 1-indexed line number */
function formatIssueWithLineNumber(issue: ValidationIssue, lines: DialogLine[]): string {
  if (!issue.lineId) return issue.message;
  const index = lines.findIndex(l => l.id === issue.lineId);
  if (index < 0) return issue.message;
  return `Line ${index + 1}: ${issue.message}`;
}

/**
 * Migrate older project files to include tab data
 * Called when opening projects that predate the tab feature
 */
function migrateEditorState(project: DialogProject): void {
  if (!project.editorState) {
    project.editorState = {
      nodePositions: {},
      nodeDimensions: {},
      viewport: { width: 900, height: 900 },
      treeViewport: { x: 0, y: 0, zoom: 1 },
      tabs: {},
      nodeTabAssignments: {},
      tabViewports: {}
    };
  }

  // Ensure tabs exist with at least the default tab
  if (!project.editorState.tabs || Object.keys(project.editorState.tabs).length === 0) {
    project.editorState.tabs = {
      [TAB_DEFAULT]: {
        id: TAB_DEFAULT,
        name: 'Main',
        order: 0,
        color: TAB_COLORS[0]
      }
    };
  }

  // Ensure nodeTabAssignments exists
  if (!project.editorState.nodeTabAssignments) {
    project.editorState.nodeTabAssignments = {};
  }

  // Ensure tabViewports exists
  if (!project.editorState.tabViewports) {
    project.editorState.tabViewports = {};
  }
}
