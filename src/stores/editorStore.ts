/**
 * Editor Store
 *
 * Manages editor UI state: selection, preview, layout.
 */

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type {
  SelectionState,
  EditorUIState,
  PreviewState,
  ActorPreviewState,
  DragState,
  AnimationCommand,
  TabDefinition,
  TabBoxNodeData,
  CrossTabConnection,
  DetailedCrossTabConnection,
  HybridTabBoxData,
  HybridLayoutMode
} from '@/types';
import {
  createEmptySelection,
  createDefaultUIState,
  createDefaultPreviewState,
  TAB_DEFAULT,
  TAB_SHOW_ALL,
  TAB_BOXED_ALL,
  TAB_HYBRID,
  TAB_COLORS
} from '@/types';
import { useDialogStore } from './dialogStore';
import { useProjectStore } from './projectStore';

export const useEditorStore = defineStore('editor', () => {
  // ============================================
  // State
  // ============================================

  /** Current selection */
  const selection = ref<SelectionState>(createEmptySelection());

  /** UI layout state */
  const uiState = ref<EditorUIState>(createDefaultUIState());

  /** Preview playback state */
  const previewState = ref<PreviewState>(createDefaultPreviewState());

  /** Skip animations in preview */
  const skipAnimations = ref(false);

  /** Fullscreen preview mode */
  const isFullscreen = ref(false);

  /** Edit mode for drag-drop positioning */
  const isEditMode = ref(true);

  /** Current drag state */
  const dragState = ref<DragState | null>(null);

  /** Playback active */
  const isPlaying = ref(false);

  /** Speed multiplier */
  const playbackSpeed = ref<0.5 | 1 | 2>(1);

  /** Delay after animation completes (seconds) */
  const lineDelay = ref(1.5);

  /** Fullscreen properties panel side (persisted to localStorage) */
  const fullscreenPropertiesSide = ref<'left' | 'right'>(
    (localStorage.getItem('fullscreenPropertiesSide') as 'left' | 'right') || 'right'
  );

  /** Fullscreen assets panel collapsed state (persisted to localStorage) */
  const isFullscreenAssetsCollapsed = ref<boolean>(
    localStorage.getItem('fullscreenAssetsCollapsed') === 'true'
  );

  /** Effect animation trigger (watched by PreviewCanvas) */
  const effectAnimationTrigger = ref<{ actorId: string; params: AnimationCommand } | null>(null);

  /** Currently active tab ID (or TAB_SHOW_ALL for show-all view) */
  const activeTabId = ref<string>(TAB_DEFAULT);

  // ============================================
  // Getters
  // ============================================

  /** Get currently selected line (if any) */
  const selectedLine = computed(() => {
    if (selection.value.lineId) {
      const dialogStore = useDialogStore();
      return dialogStore.getLineById(selection.value.lineId);
    }
    return undefined;
  });

  /** Get currently selected actor command (if any) */
  const selectedActorCommand = computed(() => {
    const line = selectedLine.value;
    if (line && selection.value.actorIndex !== null && line.actors) {
      return line.actors[selection.value.actorIndex];
    }
    return undefined;
  });

  /** Is anything selected? */
  const hasSelection = computed(() => selection.value.type !== 'none');

  /** Is show-all view active? */
  const isShowAllView = computed(() => activeTabId.value === TAB_SHOW_ALL);

  /** Is boxed-all view active? */
  const isBoxedAllView = computed(() => activeTabId.value === TAB_BOXED_ALL);

  /** Is hybrid view active? */
  const isHybridView = computed(() => activeTabId.value === TAB_HYBRID);

  /** Get hybrid layout mode from project state */
  const hybridLayoutMode = computed((): HybridLayoutMode => {
    const projectStore = useProjectStore();
    return projectStore.project.editorState.hybridLayoutMode || 'freeform';
  });

  /** Get all tabs sorted by order */
  const sortedTabs = computed((): TabDefinition[] => {
    const projectStore = useProjectStore();
    const tabs = projectStore.project.editorState.tabs || {};
    return Object.values(tabs).sort((a, b) => a.order - b.order);
  });

  /** Get the currently active tab definition (null if show-all) */
  const activeTab = computed((): TabDefinition | null => {
    if (isShowAllView.value) return null;
    const projectStore = useProjectStore();
    return projectStore.project.editorState.tabs?.[activeTabId.value] || null;
  });

  // ============================================
  // Actions - Selection
  // ============================================

  /**
   * Select a line by UUID
   */
  function selectLine(id: string): void {
    selection.value = {
      type: 'line',
      lineId: id,
      actorIndex: null,
      choiceIndex: null
    };
  }

  /**
   * Select an actor command on a line
   */
  function selectActor(lineId: string, actorIndex: number): void {
    selection.value = {
      type: 'actor',
      lineId,
      actorIndex,
      choiceIndex: null
    };
  }

  /**
   * Select a choice on a line
   */
  function selectChoice(lineId: string, choiceIndex: number): void {
    selection.value = {
      type: 'choice',
      lineId,
      actorIndex: null,
      choiceIndex
    };
  }

  /**
   * Select an inherited actor (visible from previous line, no command on current line)
   */
  function selectInheritedActor(lineId: string, actorId: string): void {
    selection.value = {
      type: 'inherited-actor',
      lineId,
      actorIndex: null,
      choiceIndex: null,
      inheritedActorId: actorId
    };
  }

  /** Select line by 1-indexed number */
  function selectLineByIndex(index: number): void {
    const dialogStore = useDialogStore();
    const line = dialogStore.clip.lines[index - 1];
    if (line) {
      selectLine(line.id);
    }
  }

  /**
   * Clear selection
   */
  function clearSelection(): void {
    selection.value = createEmptySelection();
  }

  // ============================================
  // Actions - Playback
  // ============================================

  function play(): void {
    isPlaying.value = true;
  }

  function pause(): void {
    isPlaying.value = false;
  }

  function togglePlayback(): void {
    isPlaying.value = !isPlaying.value;
  }

  function setPlaybackSpeed(speed: 0.5 | 1 | 2): void {
    playbackSpeed.value = speed;
  }

  // ============================================
  // Actions - Preview
  // ============================================

  /**
   * Set the preview line index
   */
  function setPreviewLine(index: number): void {
    pause();
    previewState.value.currentLineIndex = index;
  }

  /**
   * Step to next line in preview
   */
  function stepForward(): void {
    pause();
    const dialogStore = useDialogStore();
    if (previewState.value.currentLineIndex < dialogStore.lineCount - 1) {
      previewState.value.currentLineIndex++;
    }
  }

  /**
   * Step to previous line in preview
   */
  function stepBackward(): void {
    pause();
    if (previewState.value.currentLineIndex > 0) {
      previewState.value.currentLineIndex--;
    }
  }

  /**
   * Update visible actors in preview
   */
  function setVisibleActors(actors: Map<string, ActorPreviewState>): void {
    previewState.value.visibleActors = actors;
  }

  /**
   * Set current background
   */
  function setCurrentBackground(background: string | null): void {
    previewState.value.currentBackground = background;
  }

  // ============================================
  // Actions - UI Layout
  // ============================================

  /**
   * Update UI layout state
   */
  function updateUIState(updates: Partial<EditorUIState>): void {
    Object.assign(uiState.value, updates);
  }

  /**
   * Reset preview to initial state
   */
  function resetPreview(): void {
    pause();
    previewState.value = createDefaultPreviewState();
  }

  // ============================================
  // Actions - Fullscreen
  // ============================================

  function enterFullscreen(): void {
    isFullscreen.value = true;
  }

  function exitFullscreen(): void {
    isFullscreen.value = false;
  }

  function toggleFullscreen(): void {
    isFullscreen.value = !isFullscreen.value;
  }

  // ============================================
  // Actions - Edit Mode
  // ============================================

  function enterEditMode(): void {
    isEditMode.value = true;
  }

  function exitEditMode(): void {
    isEditMode.value = false;
    dragState.value = null;
  }

  function toggleEditMode(): void {
    if (isEditMode.value) {
      exitEditMode();
    } else {
      enterEditMode();
    }
  }

  function startDrag(state: DragState): void {
    dragState.value = state;
  }

  function endDrag(): void {
    dragState.value = null;
  }

  // ============================================
  // Actions - Animations
  // ============================================

  function setSkipAnimations(skip: boolean): void {
    skipAnimations.value = skip;
  }

  /**
   * Trigger effect animation on an actor (watched by PreviewCanvas)
   */
  function triggerEffectAnimation(actorId: string, params: AnimationCommand): void {
    effectAnimationTrigger.value = { actorId, params };
  }

  /**
   * Clear effect animation trigger after processing
   */
  function clearEffectAnimationTrigger(): void {
    effectAnimationTrigger.value = null;
  }

  // ============================================
  // Actions - Fullscreen Properties
  // ============================================

  function setFullscreenPropertiesSide(side: 'left' | 'right'): void {
    fullscreenPropertiesSide.value = side;
    localStorage.setItem('fullscreenPropertiesSide', side);
  }

  function toggleFullscreenPropertiesSide(): void {
    const newSide = fullscreenPropertiesSide.value === 'left' ? 'right' : 'left';
    setFullscreenPropertiesSide(newSide);
  }

  // ============================================
  // Actions - Fullscreen Assets
  // ============================================

  function setFullscreenAssetsCollapsed(collapsed: boolean): void {
    isFullscreenAssetsCollapsed.value = collapsed;
    localStorage.setItem('fullscreenAssetsCollapsed', String(collapsed));
  }

  function toggleFullscreenAssetsCollapsed(): void {
    setFullscreenAssetsCollapsed(!isFullscreenAssetsCollapsed.value);
  }

  // ============================================
  // Actions - Tabs
  // ============================================

  /**
   * Set active tab (or TAB_SHOW_ALL for show-all view)
   */
  function setActiveTab(tabId: string): void {
    activeTabId.value = tabId;
  }

  /**
   * Create a new tab
   * @returns The new tab's ID
   */
  function createTab(name: string): string {
    const projectStore = useProjectStore();
    const tabs = projectStore.project.editorState.tabs || {};

    const id = crypto.randomUUID();
    const existingTabs = Object.values(tabs);
    const maxOrder = existingTabs.length > 0
      ? Math.max(...existingTabs.map(t => t.order))
      : -1;

    // Pick next color from palette
    const colorIndex = existingTabs.length % TAB_COLORS.length;

    const newTab: TabDefinition = {
      id,
      name,
      order: maxOrder + 1,
      color: TAB_COLORS[colorIndex] ?? TAB_COLORS[0]
    };

    projectStore.project.editorState.tabs = {
      ...tabs,
      [id]: newTab
    };

    return id;
  }

  /**
   * Rename a tab (Main tab cannot be renamed)
   */
  function renameTab(tabId: string, name: string): void {
    if (tabId === TAB_DEFAULT) {
      return; // Main tab cannot be renamed
    }
    const projectStore = useProjectStore();
    const tab = projectStore.project.editorState.tabs?.[tabId];
    if (tab) {
      tab.name = name;
    }
  }

  /**
   * Delete a tab (must have at least one tab remaining)
   */
  function deleteTab(tabId: string): void {
    const projectStore = useProjectStore();
    const tabs = projectStore.project.editorState.tabs;
    if (!tabs || Object.keys(tabs).length <= 1) return;

    // Clean up nodeTabAssignments pointing to deleted tab
    const assignments = projectStore.project.editorState.nodeTabAssignments;
    if (assignments) {
      Object.keys(assignments).forEach(nodeId => {
        if (assignments[nodeId] === tabId) {
          delete assignments[nodeId];
        }
      });
    }

    delete tabs[tabId];

    // If deleting active tab, switch to first available
    if (activeTabId.value === tabId) {
      const remaining = Object.values(tabs).sort((a, b) => a.order - b.order);
      activeTabId.value = remaining[0]?.id || TAB_DEFAULT;
    }
  }

  /**
   * Reorder tabs by providing ordered IDs
   */
  function reorderTabs(orderedIds: string[]): void {
    const projectStore = useProjectStore();
    const tabs = projectStore.project.editorState.tabs;
    if (!tabs) return;

    orderedIds.forEach((id, index) => {
      if (tabs[id]) {
        tabs[id].order = index;
      }
    });
  }

  /**
   * Assign a node to a tab
   */
  function assignNodeToTab(nodeId: string, tabId: string): void {
    const projectStore = useProjectStore();
    if (!projectStore.project.editorState.nodeTabAssignments) {
      projectStore.project.editorState.nodeTabAssignments = {};
    }
    projectStore.project.editorState.nodeTabAssignments[nodeId] = tabId;
  }

  /**
   * Assign multiple nodes to a tab
   */
  function assignNodesToTab(nodeIds: string[], tabId: string): void {
    nodeIds.forEach(id => assignNodeToTab(id, tabId));
  }

  /**
   * Get the tab ID for a node (defaults to TAB_DEFAULT if unassigned or if tab no longer exists)
   */
  function getNodeTab(nodeId: string): string {
    const projectStore = useProjectStore();
    const tabId = projectStore.project.editorState.nodeTabAssignments?.[nodeId];
    const tabs = projectStore.project.editorState.tabs || {};
    // Return tabId only if tab actually exists, else fallback
    return (tabId && tabs[tabId]) ? tabId : TAB_DEFAULT;
  }

  /**
   * Get nodes assigned to a specific tab
   */
  function getNodesInTab(tabId: string): string[] {
    const projectStore = useProjectStore();
    const dialogStore = useDialogStore();
    const assignments = projectStore.project.editorState.nodeTabAssignments || {};

    return dialogStore.clip.lines
      .map(line => line.id)
      .filter(id => (assignments[id] || TAB_DEFAULT) === tabId);
  }

  /**
   * Get count of nodes in each tab
   */
  function getTabNodeCounts(): Record<string, number> {
    const projectStore = useProjectStore();
    const dialogStore = useDialogStore();
    const assignments = projectStore.project.editorState.nodeTabAssignments || {};
    const tabs = projectStore.project.editorState.tabs || {};

    const counts: Record<string, number> = {};
    Object.keys(tabs).forEach(tabId => { counts[tabId] = 0; });

    dialogStore.clip.lines.forEach(line => {
      const tabId = assignments[line.id] || TAB_DEFAULT;
      if (counts[tabId] !== undefined) {
        counts[tabId]++;
      } else {
        counts[TAB_DEFAULT] = (counts[TAB_DEFAULT] || 0) + 1;
      }
    });

    return counts;
  }

  /**
   * Get aggregated cross-tab connections for boxed-all view
   */
  function getCrossTabConnectionSummary(): CrossTabConnection[] {
    const projectStore = useProjectStore();
    const dialogStore = useDialogStore();
    const assignments = projectStore.project.editorState.nodeTabAssignments || {};

    // Count connections between tab pairs
    const connectionMap = new Map<string, number>();

    dialogStore.clip.lines.forEach(line => {
      const sourceTabId = assignments[line.id] || TAB_DEFAULT;

      // Check nextId connection
      if (line.nextId) {
        const targetTabId = assignments[line.nextId] || TAB_DEFAULT;
        if (sourceTabId !== targetTabId) {
          const key = `${sourceTabId}->${targetTabId}`;
          connectionMap.set(key, (connectionMap.get(key) || 0) + 1);
        }
      }

      // Check choice connections
      if (line.choiceTargetIds) {
        line.choiceTargetIds.forEach(targetId => {
          if (targetId) {
            const targetTabId = assignments[targetId] || TAB_DEFAULT;
            if (sourceTabId !== targetTabId) {
              const key = `${sourceTabId}->${targetTabId}`;
              connectionMap.set(key, (connectionMap.get(key) || 0) + 1);
            }
          }
        });
      }
    });

    // Convert to array
    const connections: CrossTabConnection[] = [];
    connectionMap.forEach((count, key) => {
      const [sourceTabId, targetTabId] = key.split('->');
      connections.push({
        sourceTabId: sourceTabId!,
        targetTabId: targetTabId!,
        connectionCount: count
      });
    });

    return connections;
  }

  /**
   * Get data for tab box nodes in boxed-all view
   */
  function getTabBoxData(): TabBoxNodeData[] {
    const projectStore = useProjectStore();
    const tabs = projectStore.project.editorState.tabs || {};
    const nodeCounts = getTabNodeCounts();
    const connections = getCrossTabConnectionSummary();

    // Compute incoming/outgoing counts per tab
    const incomingCounts: Record<string, number> = {};
    const outgoingCounts: Record<string, number> = {};

    connections.forEach(conn => {
      outgoingCounts[conn.sourceTabId] =
        (outgoingCounts[conn.sourceTabId] || 0) + conn.connectionCount;
      incomingCounts[conn.targetTabId] =
        (incomingCounts[conn.targetTabId] || 0) + conn.connectionCount;
    });

    return Object.values(tabs).map(tab => ({
      tabId: tab.id,
      tabName: tab.name,
      tabColor: tab.color,
      nodeCount: nodeCounts[tab.id] || 0,
      incomingCount: incomingCounts[tab.id] || 0,
      outgoingCount: outgoingCounts[tab.id] || 0
    }));
  }

  /**
   * Get detailed (non-aggregated) cross-tab connections for hybrid view
   */
  function getDetailedCrossTabConnections(): DetailedCrossTabConnection[] {
    const projectStore = useProjectStore();
    const dialogStore = useDialogStore();
    const assignments = projectStore.project.editorState.nodeTabAssignments || {};

    const connections: DetailedCrossTabConnection[] = [];

    dialogStore.clip.lines.forEach(line => {
      const sourceTabId = assignments[line.id] || TAB_DEFAULT;

      // Check nextId connection
      if (line.nextId) {
        const targetTabId = assignments[line.nextId] || TAB_DEFAULT;
        if (sourceTabId !== targetTabId) {
          connections.push({
            sourceNodeId: line.id,
            sourceTabId,
            targetNodeId: line.nextId,
            targetTabId,
            connectionType: 'next'
          });
        }
      }

      // Check choice connections
      if (line.choiceTargetIds) {
        line.choiceTargetIds.forEach((targetId, index) => {
          if (targetId) {
            const targetTabId = assignments[targetId] || TAB_DEFAULT;
            if (sourceTabId !== targetTabId) {
              connections.push({
                sourceNodeId: line.id,
                sourceTabId,
                targetNodeId: targetId,
                targetTabId,
                connectionType: `choice-${index}`
              });
            }
          }
        });
      }
    });

    return connections;
  }

  /**
   * Get data for tab boxes in hybrid view with main-connection details
   */
  function getHybridTabBoxData(): HybridTabBoxData[] {
    const tabData = getTabBoxData();
    const detailedConnections = getDetailedCrossTabConnections();

    return tabData
      .filter(tab => tab.tabId !== TAB_DEFAULT) // Exclude main tab
      .map(tab => {
        // Find connections to/from main tab
        const outgoingToMain = detailedConnections
          .filter(c => c.sourceTabId === tab.tabId && c.targetTabId === TAB_DEFAULT)
          .map(c => c.targetNodeId);

        const incomingFromMain = detailedConnections
          .filter(c => c.targetTabId === tab.tabId && c.sourceTabId === TAB_DEFAULT)
          .map(c => c.sourceNodeId);

        return {
          ...tab,
          outgoingToMain: [...new Set(outgoingToMain)],
          incomingFromMain: [...new Set(incomingFromMain)]
        };
      });
  }

  /**
   * Set hybrid view layout mode
   */
  function setHybridLayoutMode(mode: HybridLayoutMode): void {
    const projectStore = useProjectStore();
    projectStore.project.editorState.hybridLayoutMode = mode;
  }

  /**
   * Set a hybrid box position (for dragging)
   */
  function setHybridBoxPosition(tabId: string, pos: { x: number; y: number }): void {
    const projectStore = useProjectStore();
    if (!projectStore.project.editorState.hybridBoxPositions) {
      projectStore.project.editorState.hybridBoxPositions = {};
    }
    projectStore.project.editorState.hybridBoxPositions[tabId] = pos;
  }

  /**
   * Get persisted hybrid box positions
   */
  function getHybridBoxPositions(): Record<string, { x: number; y: number }> {
    const projectStore = useProjectStore();
    return projectStore.project.editorState.hybridBoxPositions || {};
  }

  /**
   * Clear hybrid box positions (when switching layout modes)
   */
  function clearHybridBoxPositions(): void {
    const projectStore = useProjectStore();
    projectStore.project.editorState.hybridBoxPositions = {};
  }

  return {
    // State
    selection,
    uiState,
    previewState,
    skipAnimations,
    isFullscreen,
    isEditMode,
    dragState,
    fullscreenPropertiesSide,
    isFullscreenAssetsCollapsed,
    isPlaying,
    playbackSpeed,
    lineDelay,
    effectAnimationTrigger,
    activeTabId,

    // Getters
    selectedLine,
    selectedActorCommand,
    hasSelection,
    isShowAllView,
    isBoxedAllView,
    isHybridView,
    hybridLayoutMode,
    sortedTabs,
    activeTab,

    // Actions - Selection
    selectLine,
    selectLineByIndex,
    selectActor,
    selectChoice,
    selectInheritedActor,
    clearSelection,

    // Actions - Playback
    play,
    pause,
    togglePlayback,
    setPlaybackSpeed,

    // Actions - Preview
    setPreviewLine,
    stepForward,
    stepBackward,
    setVisibleActors,
    setCurrentBackground,
    resetPreview,

    // Actions - UI
    updateUIState,

    // Actions - Fullscreen
    enterFullscreen,
    exitFullscreen,
    toggleFullscreen,

    // Actions - Edit Mode
    enterEditMode,
    exitEditMode,
    toggleEditMode,
    startDrag,
    endDrag,

    // Actions - Animations
    setSkipAnimations,
    triggerEffectAnimation,
    clearEffectAnimationTrigger,

    // Actions - Fullscreen Properties
    setFullscreenPropertiesSide,
    toggleFullscreenPropertiesSide,

    // Actions - Fullscreen Assets
    setFullscreenAssetsCollapsed,
    toggleFullscreenAssetsCollapsed,

    // Actions - Tabs
    setActiveTab,
    createTab,
    renameTab,
    deleteTab,
    reorderTabs,
    assignNodeToTab,
    assignNodesToTab,
    getNodeTab,
    getNodesInTab,
    getTabNodeCounts,
    getCrossTabConnectionSummary,
    getTabBoxData,

    // Actions - Hybrid View
    getDetailedCrossTabConnections,
    getHybridTabBoxData,
    setHybridLayoutMode,
    setHybridBoxPosition,
    getHybridBoxPositions,
    clearHybridBoxPositions
  };
});
