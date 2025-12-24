<script setup lang="ts">
/**
 * AppHeader Component
 *
 * Top bar with project name, file menu, and settings.
 * Implements file operations: New, Open, Save, Import, Export, Templates
 */

import { ref, computed, onMounted } from 'vue';
import { useProjectStore } from '@/stores';
import { useDialogStore } from '@/stores/dialogStore';
import { useAssetStore } from '@/stores/assetStore';
import { importClipJson, importActorsJson, createPlaceholderActors } from '@/utils/jsonImporter';
import { validateClip } from '@/utils/validation';
import type { ActorRegistry } from '@/types';

const projectStore = useProjectStore();
const dialogStore = useDialogStore();
const assetStore = useAssetStore();

const projectName = computed(() => projectStore.projectName);
const isDirty = computed(() => projectStore.isDirty);

/** Validation error count for export badge */
const validationErrorCount = computed(() => {
  const hasTexture = (filename: string) => assetStore.hasAsset(filename);
  const result = validateClip(dialogStore.clip, dialogStore.actorRegistry, hasTexture);
  return result.issues.filter(i => i.severity === 'error').length;
});

/** Hidden file input refs */
const openInput = ref<HTMLInputElement | null>(null);
const importClipInput = ref<HTMLInputElement | null>(null);
const importActorsInput = ref<HTMLInputElement | null>(null);

/** Import modal state */
const showImportModal = ref(false);
const importClipFile = ref<File | null>(null);
const importActorsFile = ref<File | null>(null);

/** Export error state */
const showExportError = ref(false);
const exportErrors = ref<string[]>([]);

/** Export choice modal state */
const showExportChoice = ref(false);

/** Import disabled modal state */
const showImportDisabled = ref(false);

/** Templates modal state */
const showTemplatesModal = ref(false);
const availableTemplates = ref<{ id: string; name: string; description: string }[]>([]);
const selectedTemplate = ref<string | null>(null);
const templateLoading = ref(false);

/** Template metadata - describes each template */
const templateMetadata: Record<string, { name: string; description: string }> = {
  'template_1': {
    name: 'Linear Encounter',
    description: 'A straight dialog showcasing actor transitions, movement, and background changes.'
  },
  'template_2': {
    name: 'Snack Quest',
    description: 'A branching dialog with multiple choices and converging paths.'
  }
};

/** Discover available templates using Vite's import.meta.glob */
const templateClips = import.meta.glob<{ default: unknown }>(
  '@/assets/template/*/clip.json',
  { eager: true }
);

const templateActors = import.meta.glob<{ default: unknown }>(
  '@/assets/template/*/actors.json',
  { eager: true }
);

/** Initialize available templates list */
onMounted(() => {
  const templates: { id: string; name: string; description: string }[] = [];

  // Extract template IDs from the glob paths
  for (const path of Object.keys(templateClips)) {
    const match = path.match(/template\/([^/]+)\/clip\.json$/);
    if (match && match[1]) {
      const templateId = match[1];
      const meta = templateMetadata[templateId] || {
        name: templateId,
        description: 'No description available'
      };
      templates.push({
        id: templateId,
        name: meta.name,
        description: meta.description
      });
    }
  }

  // Sort by template ID
  templates.sort((a, b) => a.id.localeCompare(b.id));
  availableTemplates.value = templates;
});

/** Create new project */
function handleNew() {
  if (isDirty.value) {
    if (!confirm('You have unsaved changes. Create a new project anyway?')) {
      return;
    }
  }
  const name = prompt('Enter project name:', 'untitled');
  if (name) {
    projectStore.newProject(name);
  }
}

/** Open project file dialog */
function handleOpen() {
  if (isDirty.value) {
    if (!confirm('You have unsaved changes. Open a different project anyway?')) {
      return;
    }
  }
  openInput.value?.click();
}

/** Handle project file selection */
async function onOpenFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    try {
      await projectStore.openProject(file);
    } catch (err) {
      alert(`Failed to open project: ${err}`);
    }
  }
  input.value = '';
}

/** Save project */
async function handleSave() {
  try {
    await projectStore.saveProject();
  } catch (err) {
    alert(`Failed to save project: ${err}`);
  }
}

/** Open import modal (temporarily disabled) */
function handleImport() {
  showImportDisabled.value = true;
  // Original import modal code - uncomment to re-enable:
  // showImportModal.value = true;
  // importClipFile.value = null;
  // importActorsFile.value = null;
}

/** Handle clip.json file selection */
function onImportClipFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    if (file.name !== 'clip.json') {
      alert('File must be named "clip.json"');
      input.value = '';
      return;
    }
    importClipFile.value = file;
  }
  input.value = '';
}

/** Handle actors.json file selection */
function onImportActorsFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    if (file.name !== 'actors.json') {
      alert('File must be named "actors.json"');
      input.value = '';
      return;
    }
    importActorsFile.value = file;
  }
  input.value = '';
}

/** Submit import */
async function submitImport() {
  try {
    await projectStore.importFromJson(importClipFile.value, importActorsFile.value);
    showImportModal.value = false;
  } catch (err) {
    alert(`Import failed: ${err}`);
  }
}

/** Close import modal */
function closeImportModal() {
  showImportModal.value = false;
  importClipFile.value = null;
  importActorsFile.value = null;
}

/** Open export choice modal */
function handleExport() {
  showExportChoice.value = true;
}

/** Full export (ZIP with all assets) */
async function handleFullExport() {
  showExportChoice.value = false;
  try {
    const result = await projectStore.exportToGame();
    if (!result.success) {
      exportErrors.value = result.errors;
      showExportError.value = true;
    }
  } catch (err) {
    alert(`Export failed: ${err}`);
  }
}

/** Clip.json only export */
async function handleClipJsonExport() {
  showExportChoice.value = false;
  try {
    const result = await projectStore.exportClipJsonOnly();
    if (!result.success) {
      exportErrors.value = result.errors;
      showExportError.value = true;
    }
  } catch (err) {
    alert(`Export failed: ${err}`);
  }
}

/** Close export error modal */
function closeExportError() {
  showExportError.value = false;
  exportErrors.value = [];
}

/** Open templates modal */
function handleTemplates() {
  if (isDirty.value) {
    if (!confirm('You have unsaved changes. Load a template anyway?')) {
      return;
    }
  }
  selectedTemplate.value = null;
  showTemplatesModal.value = true;
}

/** Close templates modal */
function closeTemplatesModal() {
  showTemplatesModal.value = false;
  selectedTemplate.value = null;
}

/** Select a template */
function selectTemplate(templateId: string) {
  selectedTemplate.value = templateId;
}

/** Load selected template */
async function loadTemplate() {
  if (!selectedTemplate.value) return;

  templateLoading.value = true;

  try {
    const templateId = selectedTemplate.value;

    // Find the clip and actors paths
    const clipPath = Object.keys(templateClips).find(p => p.includes(`/${templateId}/clip.json`));
    const actorsPath = Object.keys(templateActors).find(p => p.includes(`/${templateId}/actors.json`));

    if (!clipPath) {
      throw new Error(`Template clip.json not found for ${templateId}`);
    }

    // Get the imported JSON data - glob returns { default: ... } wrapper
    const clipModule = templateClips[clipPath];
    const actorsModule = actorsPath ? templateActors[actorsPath] : null;

    // Extract actual data from .default property
    const clipData = (clipModule as { default: unknown }).default ?? clipModule;
    const actorsData = actorsModule ? (actorsModule as { default: unknown }).default ?? actorsModule : null;

    // Convert to JSON strings for the importer (it expects strings)
    const clipJson = JSON.stringify(clipData);
    const actorsJson = actorsData ? JSON.stringify(actorsData) : null;

    // Parse using existing importers
    const clipResult = importClipJson(clipJson, templateId);

    let registry: ActorRegistry;
    if (actorsJson) {
      registry = importActorsJson(actorsJson);
      dialogStore.loadRegistry(registry);
    } else {
      // Create placeholders if no actors.json
      registry = createPlaceholderActors(clipResult.referencedActorIds);
      dialogStore.loadRegistry(registry);
    }

    dialogStore.loadClip(clipResult.clip);

    // Update projectStore.project to set the title correctly
    projectStore.project.clip = clipResult.clip;
    projectStore.project.actorRegistry = registry;

    // Clear user assets (templates use native assets)
    assetStore.clear();

    // Reload default assets so template textures are available
    const { actorFolders } = await assetStore.loadDefaultAssets();
    for (const folder of actorFolders) {
      const existingGroup = dialogStore.actorGroupRegistry.groups[folder.folderName];
      if (!existingGroup) {
        dialogStore.addActorGroup(folder.folderName, 1.0);
      }
      // Add folder textures (skip if texture key already exists in group)
      for (const tex of folder.textures) {
        const group = dialogStore.actorGroupRegistry.groups[folder.folderName];
        if (group && !group.textures[tex.textureKey]) {
          dialogStore.addTextureToGroup(folder.folderName, tex.textureKey, tex.filename);
        }
      }
    }

    // Mark as dirty since it's a new project
    projectStore.markDirty();

    showTemplatesModal.value = false;
  } catch (err) {
    alert(`Failed to load template: ${err}`);
  } finally {
    templateLoading.value = false;
  }
}
</script>

<template>
  <header class="app-header">
    <div class="header-left">
      <h1 class="app-title">Dialog Editor</h1>
    </div>

    <div class="header-center">
      <span class="project-name">
        {{ projectName }}
        <span v-if="isDirty" class="dirty-indicator">*</span>
      </span>
    </div>

    <div class="header-right">
      <button class="header-btn" @click="handleNew">New</button>
      <button class="header-btn" @click="handleOpen">Open</button>
      <button class="header-btn" @click="handleSave">Save</button>
      <button class="header-btn header-btn--templates" @click="handleTemplates">Templates</button>
      <button class="header-btn header-btn--secondary" @click="handleImport">Import</button>
      <button class="header-btn header-btn--primary" @click="handleExport">
        Export
        <span v-if="validationErrorCount > 0" class="error-badge">{{ validationErrorCount }}</span>
      </button>
    </div>

    <!-- Hidden file inputs -->
    <input
      ref="openInput"
      type="file"
      accept=".dialogproj"
      style="display: none"
      @change="onOpenFile"
    />

    <!-- Import Disabled Modal -->
    <div v-if="showImportDisabled" class="modal-overlay" @click.self="showImportDisabled = false">
      <div class="modal">
        <div class="modal__header">
          <h2 class="modal__title">Import Disabled</h2>
          <button class="modal__close" @click="showImportDisabled = false">&times;</button>
        </div>
        <div class="modal__body">
          <p class="modal__hint">Please use save/load for continued working through the tool.</p>
        </div>
        <div class="modal__footer">
          <button class="modal__btn modal__btn--primary" @click="showImportDisabled = false">OK</button>
        </div>
      </div>
    </div>

    <!-- Import Modal -->
    <div v-if="showImportModal" class="modal-overlay" @click.self="closeImportModal">
      <div class="modal">
        <div class="modal__header">
          <h2 class="modal__title">Import JSON Files</h2>
          <button class="modal__close" @click="closeImportModal">&times;</button>
        </div>
        <div class="modal__body">
          <p class="modal__hint">Import existing clip.json and/or actors.json files.</p>

          <div class="import-slot">
            <label class="import-slot__label">clip.json (dialog content)</label>
            <div class="import-slot__content">
              <span v-if="importClipFile" class="import-slot__filename">
                {{ importClipFile.name }}
                <button class="import-slot__clear" @click="importClipFile = null">&times;</button>
              </span>
              <button v-else class="import-slot__btn" @click="importClipInput?.click()">
                Select File
              </button>
            </div>
            <input
              ref="importClipInput"
              type="file"
              accept=".json"
              style="display: none"
              @change="onImportClipFile"
            />
          </div>

          <div class="import-slot">
            <label class="import-slot__label">actors.json (actor registry)</label>
            <div class="import-slot__content">
              <span v-if="importActorsFile" class="import-slot__filename">
                {{ importActorsFile.name }}
                <button class="import-slot__clear" @click="importActorsFile = null">&times;</button>
              </span>
              <button v-else class="import-slot__btn" @click="importActorsInput?.click()">
                Select File
              </button>
            </div>
            <input
              ref="importActorsInput"
              type="file"
              accept=".json"
              style="display: none"
              @change="onImportActorsFile"
            />
          </div>
        </div>
        <div class="modal__footer">
          <button class="modal__btn modal__btn--cancel" @click="closeImportModal">Cancel</button>
          <button
            class="modal__btn modal__btn--primary"
            :disabled="!importClipFile && !importActorsFile"
            @click="submitImport"
          >
            Import
          </button>
        </div>
      </div>
    </div>

    <!-- Export Error Modal -->
    <div v-if="showExportError" class="modal-overlay" @click.self="closeExportError">
      <div class="modal modal--error">
        <div class="modal__header">
          <h2 class="modal__title">Export Failed</h2>
          <button class="modal__close" @click="closeExportError">&times;</button>
        </div>
        <div class="modal__body">
          <p class="modal__hint">Please fix the following errors before exporting:</p>
          <ul class="error-list">
            <li v-for="(error, index) in exportErrors" :key="index" class="error-list__item">
              {{ error }}
            </li>
          </ul>
        </div>
        <div class="modal__footer">
          <button class="modal__btn modal__btn--primary" @click="closeExportError">OK</button>
        </div>
      </div>
    </div>

    <!-- Export Choice Modal -->
    <div v-if="showExportChoice" class="modal-overlay" @click.self="showExportChoice = false">
      <div class="modal">
        <div class="modal__header">
          <h2 class="modal__title">Export</h2>
          <button class="modal__close" @click="showExportChoice = false">&times;</button>
        </div>
        <div class="modal__footer">
          <button class="modal__btn modal__btn--secondary" @click="handleClipJsonExport">Clip.json Only</button>
          <button class="modal__btn modal__btn--primary" @click="handleFullExport">Full Export</button>
        </div>
      </div>
    </div>

    <!-- Templates Modal -->
    <div v-if="showTemplatesModal" class="modal-overlay" @click.self="closeTemplatesModal">
      <div class="modal modal--templates">
        <div class="modal__header">
          <h2 class="modal__title">Load Template</h2>
          <button class="modal__close" @click="closeTemplatesModal">&times;</button>
        </div>
        <div class="modal__body">
          <p class="modal__hint">Select a template to start with a pre-built dialog structure.</p>

          <div v-if="availableTemplates.length === 0" class="templates-empty">
            No templates available
          </div>

          <div v-else class="templates-list">
            <div
              v-for="template in availableTemplates"
              :key="template.id"
              class="template-item"
              :class="{ 'template-item--selected': selectedTemplate === template.id }"
              @click="selectTemplate(template.id)"
            >
              <div class="template-item__name">{{ template.name }}</div>
              <div class="template-item__description">{{ template.description }}</div>
              <div class="template-item__id">{{ template.id }}</div>
            </div>
          </div>
        </div>
        <div class="modal__footer">
          <button class="modal__btn modal__btn--cancel" @click="closeTemplatesModal">Cancel</button>
          <button
            class="modal__btn modal__btn--primary"
            :disabled="!selectedTemplate || templateLoading"
            @click="loadTemplate"
          >
            {{ templateLoading ? 'Loading...' : 'Load Template' }}
          </button>
        </div>
      </div>
    </div>
  </header>
</template>

<style scoped>
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  padding: 0 16px;
  background: #1e1e1e;
  border-bottom: 1px solid #333;
  color: #fff;
}

.header-left,
.header-center,
.header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.app-title {
  font-size: 16px;
  font-weight: 600;
  margin: 0;
}

.project-name {
  font-size: 14px;
  color: #ccc;
}

.dirty-indicator {
  color: #f0a030;
}

.header-btn {
  padding: 6px 12px;
  background: #333;
  border: 1px solid #444;
  border-radius: 4px;
  color: #ccc;
  cursor: pointer;
  font-size: 13px;
}

.header-btn:hover:not(:disabled) {
  background: #444;
}

.header-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.header-btn--secondary {
  background: #4a5568;
  border-color: #5a6578;
}

.header-btn--secondary:hover {
  background: #5a6578;
}

.header-btn--templates {
  background: #7c3aed;
  border-color: #6d28d9;
  color: #fff;
}

.header-btn--templates:hover {
  background: #6d28d9;
}

.header-btn--primary {
  background: #3b82f6;
  border-color: #2563eb;
  color: #fff;
}

.header-btn--primary:hover {
  background: #2563eb;
}

.error-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  margin-left: 6px;
  background: #ef4444;
  color: white;
  border-radius: 9px;
  font-size: 11px;
  font-weight: 600;
}

/* Modal styles */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal {
  background: #1e1e1e;
  border: 1px solid #333;
  border-radius: 8px;
  width: 400px;
  max-width: 90%;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.5);
}

.modal--error {
  border-color: #dc2626;
}

.modal__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  border-bottom: 1px solid #333;
}

.modal__title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.modal__close {
  background: none;
  border: none;
  color: #888;
  font-size: 20px;
  cursor: pointer;
  padding: 0;
  line-height: 1;
}

.modal__close:hover {
  color: #fff;
}

.modal__body {
  padding: 16px;
}

.modal__hint {
  color: #888;
  font-size: 13px;
  margin: 0 0 16px 0;
}

.modal__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 16px;
  border-top: 1px solid #333;
}

.modal__btn {
  padding: 8px 16px;
  border-radius: 4px;
  font-size: 13px;
  cursor: pointer;
}

.modal__btn--cancel {
  background: #333;
  border: 1px solid #444;
  color: #ccc;
}

.modal__btn--cancel:hover {
  background: #444;
}

.modal__btn--primary {
  background: #3b82f6;
  border: 1px solid #2563eb;
  color: #fff;
}

.modal__btn--primary:hover {
  background: #2563eb;
}

.modal__btn--primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Import slot styles */
.import-slot {
  margin-bottom: 12px;
}

.import-slot__label {
  display: block;
  font-size: 12px;
  color: #888;
  margin-bottom: 6px;
}

.import-slot__content {
  display: flex;
  align-items: center;
  gap: 8px;
}

.import-slot__filename {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: #2d2d2d;
  border-radius: 4px;
  color: #3b82f6;
  font-size: 13px;
}

.import-slot__clear {
  background: none;
  border: none;
  color: #888;
  cursor: pointer;
  font-size: 14px;
  padding: 0;
}

.import-slot__clear:hover {
  color: #dc2626;
}

.import-slot__btn {
  padding: 8px 12px;
  background: #2d2d2d;
  border: 1px dashed #444;
  border-radius: 4px;
  color: #888;
  cursor: pointer;
  font-size: 13px;
}

.import-slot__btn:hover {
  border-color: #3b82f6;
  color: #3b82f6;
}

/* Error list styles */
.error-list {
  margin: 0;
  padding: 0 0 0 20px;
  color: #ef4444;
}

.error-list__item {
  margin-bottom: 6px;
  font-size: 13px;
}

/* Templates modal styles */
.modal--templates {
  width: 480px;
}

.templates-empty {
  text-align: center;
  color: #666;
  padding: 24px;
  font-style: italic;
}

.templates-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 300px;
  overflow-y: auto;
}

.template-item {
  padding: 12px;
  background: #2d2d2d;
  border: 2px solid #444;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.15s;
}

.template-item:hover {
  border-color: #666;
  background: #333;
}

.template-item--selected {
  border-color: #7c3aed;
  background: rgba(124, 58, 237, 0.15);
}

.template-item__name {
  font-size: 14px;
  font-weight: 600;
  color: #fff;
  margin-bottom: 4px;
}

.template-item__description {
  font-size: 12px;
  color: #888;
  line-height: 1.4;
  margin-bottom: 6px;
}

.template-item__id {
  font-size: 10px;
  color: #666;
  font-family: monospace;
}
</style>
