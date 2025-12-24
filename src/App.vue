<script setup lang="ts">
/**
 * App Root Component
 *
 * Entry point that renders the main application layout.
 * Handles popout mode for preview window.
 * Also handles unsaved changes warning on page unload.
 */
import { computed, onMounted, onUnmounted, watch } from 'vue';
import PreviewPopout from '@/components/preview/PreviewPopout.vue';
import { useAssetStore } from '@/stores/assetStore';
import { useProjectStore } from '@/stores/projectStore';
import { useDialogStore } from '@/stores/dialogStore';
import { useEditorStore } from '@/stores/editorStore';
import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts';

const assetStore = useAssetStore();
const projectStore = useProjectStore();
const dialogStore = useDialogStore();
const editorStore = useEditorStore();

// Initialize keyboard shortcuts (only for main window, handled via onMounted guard)
useKeyboardShortcuts();

// Check if we're in popout mode
const isPopoutMode = computed(() => {
  const params = new URLSearchParams(window.location.search);
  return params.get('popout') === 'preview';
});

// BroadcastChannel for popout sync
let channel: BroadcastChannel | null = null;

// Warn user about unsaved changes before closing
function handleBeforeUnload(event: BeforeUnloadEvent) {
  if (projectStore.isDirty && !isPopoutMode.value) {
    event.preventDefault();
    event.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
    return event.returnValue;
  }
}

/** Send full state to popout window */
function sendFullSync() {
  if (channel) {
    try {
      // Must convert Vue reactive proxies to plain objects for BroadcastChannel
      const plainData = JSON.parse(JSON.stringify({
        clip: dialogStore.clip,
        actorRegistry: dialogStore.actorRegistry,
        currentLineIndex: editorStore.previewState.currentLineIndex,
        assets: Array.from(assetStore.assets.values())
      }));
      channel.postMessage({ type: 'full-sync', data: plainData });
    } catch (err) {
      console.error('[App] Failed to serialize state for popout:', err);
    }
  }
}

/** Handle messages from popout window */
function handleChannelMessage(event: MessageEvent) {
  const { type, currentLineIndex } = event.data;

  if (type === 'request-sync') {
    // Popout window is requesting full state
    sendFullSync();
  } else if (type === 'preview-state') {
    // Popout changed the preview line
    if (currentLineIndex !== undefined) {
      editorStore.setPreviewLine(currentLineIndex);
    }
  }
}

// Load default assets on app startup and register actors
onMounted(async () => {
  // Set up BroadcastChannel (for both main and popout windows)
  channel = new BroadcastChannel('dialog-editor-preview');
  channel.onmessage = handleChannelMessage;

  // Only load assets in main window (popout will receive via sync)
  if (!isPopoutMode.value) {
    const { actorFolders } = await assetStore.loadDefaultAssets();

    // Auto-register actors from folder structure (one actor per folder)
    for (const folder of actorFolders) {
      if (!dialogStore.actorGroupRegistry.groups[folder.folderName]) {
        dialogStore.addActorGroup(folder.folderName, 1.0);
        for (const tex of folder.textures) {
          dialogStore.addTextureToGroup(folder.folderName, tex.textureKey, tex.filename);
        }
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
  }
});

onUnmounted(() => {
  if (channel) {
    channel.close();
  }
  window.removeEventListener('beforeunload', handleBeforeUnload);
});

// Watch for changes and sync to popout window (main window only)
watch(
  () => [
    dialogStore.clip,
    dialogStore.actorRegistry,
    editorStore.previewState.currentLineIndex
  ],
  () => {
    if (!isPopoutMode.value && channel) {
      // Send updated state to popout
      // Must convert Vue reactive proxies to plain objects for BroadcastChannel
      try {
        const plainData = JSON.parse(JSON.stringify({
          clip: dialogStore.clip,
          actorRegistry: dialogStore.actorRegistry,
          currentLineIndex: editorStore.previewState.currentLineIndex,
          assets: Array.from(assetStore.assets.values())
        }));
        channel.postMessage({ type: 'full-sync', data: plainData });
      } catch (err) {
        console.error('[App] Failed to serialize state for popout:', err);
      }
    }
  },
  { deep: true }
);
</script>

<template>
  <!-- Popout mode: just show preview -->
  <PreviewPopout v-if="isPopoutMode" />

  <!-- Normal mode: use router -->
  <router-view v-else />
</template>
