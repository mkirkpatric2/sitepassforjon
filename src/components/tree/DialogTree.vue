<script setup lang="ts">
/**
 * DialogTree Component
 *
 * Vue Flow wrapper for the node-based dialog graph.
 * Syncs with dialogStore and editorStore for state management.
 */
import { computed, ref, markRaw, watch, nextTick } from 'vue';
import { VueFlow, useVueFlow, type Node, type Edge, type Connection, type NodeMouseEvent } from '@vue-flow/core';
import { Controls } from '@vue-flow/controls';
import { MiniMap } from '@vue-flow/minimap';
import '@vue-flow/core/dist/style.css';
import '@vue-flow/core/dist/theme-default.css';
import '@vue-flow/controls/dist/style.css';
import '@vue-flow/minimap/dist/style.css';

import DialogNode from './nodes/DialogNode.vue';
import TabBoxNode from './nodes/TabBoxNode.vue';
import TabBar from './TabBar.vue';
import TabDeleteModal from './TabDeleteModal.vue';
import TabChoicePopup from './TabChoicePopup.vue';
import BoxedLegend from './BoxedLegend.vue';
import { useDialogStore } from '@/stores/dialogStore';
import { useEditorStore } from '@/stores/editorStore';
import { useProjectStore } from '@/stores/projectStore';
import { TAB_DEFAULT } from '@/types';
import type { HybridTabBoxData } from '@/types';
import { validateClip, lineHasErrors, lineHasWarnings, type ValidationResult } from '@/utils/validation';
import { computeTreeLayout } from '@/utils/treeLayout';
import { computeBoxedLayout } from '@/utils/boxedLayout';
import { computeHybridLayout } from '@/utils/hybridLayout';
import { measureTextHeight } from '@/utils/textMeasure';
import { useNodeAutoSize } from '@/composables/useNodeAutoSize';
import { useNodePositionRequest } from '@/composables/useNodePositionRequest';
import { useNodeNavigation } from '@/composables/useNodeNavigation';

const dialogStore = useDialogStore();
const editorStore = useEditorStore();
const projectStore = useProjectStore();

// Vue Flow instance for programmatic control
const { setNodes, setEdges, getViewport, setViewport } = useVueFlow();

// Node positions (persisted in editor state)
const nodePositions = ref<Record<string, { x: number; y: number }>>({});

// Track line count and IDs to detect structural changes vs property edits
const previousLineCount = ref(0);
const previousLineIds = ref<Set<string>>(new Set());

// Node dimensions (persisted in editor state)
const nodeDimensions = ref<Record<string, { width: number; height: number }>>({});

// Auto-size composable for cross-component resize requests
const { resizeRequests } = useNodeAutoSize();

// Position request composable for properties panel node additions
const { consumePositionRequest } = useNodePositionRequest();

// Navigation request composable for Go To button in properties panel
const { navigationRequest } = useNodeNavigation();

/** Auto-size height for a single node */
function autoSizeNode(lineId: string): void {
  const line = dialogStore.getLineById(lineId);
  if (!line) return;

  const currentWidth = nodeDimensions.value[lineId]?.width ?? 200;
  const result = measureTextHeight({
    text: line.text,
    width: currentWidth,
    hasChoices: (line.choices?.length ?? 0) > 0
  });

  nodeDimensions.value[lineId] = {
    width: currentWidth,
    height: result.height
  };
}

/** Auto-size heights for all nodes */
function autoSizeAllNodes(): void {
  for (const line of dialogStore.clip.lines) {
    autoSizeNode(line.id);
  }
}

/** Check if a node position is within the visible viewport */
function isPositionInViewport(pos: { x: number; y: number }): boolean {
  const container = document.querySelector('.dialog-tree');
  if (!container) return true;

  const { x: vpX, y: vpY, zoom } = getViewport();
  const { width, height } = container.getBoundingClientRect();

  const screenX = pos.x * zoom + vpX;
  const screenY = pos.y * zoom + vpY;

  const margin = 50;
  return screenX >= margin && screenX <= width - margin &&
         screenY >= margin && screenY <= height - margin;
}

/** Pan viewport to center on a node position (keeping current zoom) */
function panToShowNode(pos: { x: number; y: number }): void {
  const container = document.querySelector('.dialog-tree');
  if (!container) return;

  const { zoom } = getViewport();
  const { width, height } = container.getBoundingClientRect();

  const newVpX = -(pos.x * zoom) + width / 2;
  const newVpY = -(pos.y * zoom) + height / 2;

  setViewport({ x: newVpX, y: newVpY, zoom }, { duration: 200 });
}

// Context menu state
const contextMenu = ref<{ visible: boolean; x: number; y: number; nodeId: string | null }>({
  visible: false,
  x: 0,
  y: 0,
  nodeId: null
});

// Tab delete modal state
const tabDeleteModalId = ref<string | null>(null);

// Tab choice popup state (for "Add Line After..." with tab selection)
const tabChoicePopup = ref<{ visible: boolean; x: number; y: number; sourceNodeId: string | null }>({
  visible: false,
  x: 0,
  y: 0,
  sourceNodeId: null
});

// Custom node types - using 'as any' to work around Vue Flow's strict typing
const nodeTypes = {
  dialog: markRaw(DialogNode),
  tabBox: markRaw(TabBoxNode)
} as any;

// Validation result (computed for real-time warnings)
const validationResult = computed<ValidationResult>(() => {
  return validateClip(dialogStore.clip, dialogStore.actorRegistry);
});

// Computed tree layout (auto-positions nodes based on tree structure)
const computedLayout = computed(() => {
  return computeTreeLayout(
    dialogStore.clip.lines,
    dialogStore.clip.startIndex,
    1200
  );
});

/**
 * Compute Vue Flow nodes from dialog lines
 */
const nodes = computed<Node[]>(() => {
  const startIndex = dialogStore.clip.startIndex;
  const isShowAll = editorStore.isShowAllView;

  return dialogStore.clip.lines.map((line, index) => {
    // Get position: stored > computed layout > fallback
    const pos = nodePositions.value[line.id] ?? computedLayout.value[line.id] ?? { x: 50, y: index * 150 };
    const dims = nodeDimensions.value[line.id];

    // Get tab color for show-all mode
    const nodeTabId = editorStore.getNodeTab(line.id);
    const nodeTab = editorStore.sortedTabs.find(t => t.id === nodeTabId);
    const tabColor = nodeTab?.color;

    return {
      id: line.id,
      type: 'dialog',
      position: pos,
      data: {
        line,
        isStart: index === startIndex,
        hasErrors: lineHasErrors(validationResult.value, line.id),
        hasWarnings: lineHasWarnings(validationResult.value, line.id),
        width: dims?.width,
        height: dims?.height,
        tabColor: isShowAll ? tabColor : undefined,
        isShowAll
      }
    };
  });
});

/**
 * Check if two nodes are on different tabs
 */
function isCrossTabEdge(sourceId: string, targetId: string): boolean {
  const sourceTab = editorStore.getNodeTab(sourceId);
  const targetTab = editorStore.getNodeTab(targetId);
  return sourceTab !== targetTab;
}

/**
 * Compute Vue Flow edges from dialog line connections
 */
const edges = computed<Edge[]>(() => {
  const result: Edge[] = [];
  const isShowAll = editorStore.isShowAllView;

  for (const line of dialogStore.clip.lines) {
    // Regular next connection
    if (line.nextId) {
      const isCrossTab = isShowAll && isCrossTabEdge(line.id, line.nextId);
      result.push({
        id: `${line.id}->${line.nextId}`,
        source: line.id,
        target: line.nextId,
        type: 'smoothstep',
        animated: false,
        style: {
          stroke: '#3b82f6',
          strokeWidth: 2,
          ...(isCrossTab ? { strokeDasharray: '5,5' } : {})
        }
      });
    }

    // Choice connections
    if (line.choices && line.choiceTargetIds) {
      for (let i = 0; i < line.choiceTargetIds.length; i++) {
        const targetId = line.choiceTargetIds[i];
        if (targetId) {
          const isCrossTab = isShowAll && isCrossTabEdge(line.id, targetId);
          result.push({
            id: `${line.id}-choice-${i}->${targetId}`,
            source: line.id,
            sourceHandle: `choice-${i}`,
            target: targetId,
            type: 'smoothstep',
            animated: false,
            label: line.choices[i] ?? '',
            labelStyle: { fontSize: 10 },
            style: {
              stroke: '#8b5cf6',
              strokeWidth: 2,
              ...(isCrossTab ? { strokeDasharray: '5,5' } : {})
            }
          });
        }
      }
    }
  }

  return result;
});

/**
 * Compute filtered nodes based on active tab
 */
const filteredNodes = computed<Node[]>(() => {
  if (editorStore.isShowAllView) {
    return nodes.value;
  }

  const activeTabId = editorStore.activeTabId;
  return nodes.value.filter(node => {
    const nodeTab = editorStore.getNodeTab(node.id);
    return nodeTab === activeTabId;
  });
});

/**
 * Compute filtered edges (only show edges where both endpoints are visible)
 */
const filteredEdges = computed<Edge[]>(() => {
  if (editorStore.isShowAllView) {
    return edges.value;
  }

  const visibleNodeIds = new Set(filteredNodes.value.map(n => n.id));
  return edges.value.filter(edge => {
    return visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target);
  });
});

/**
 * Compute cross-tab connections for portal indicators
 */
const crossTabConnections = computed(() => {
  if (editorStore.isShowAllView) {
    return { outgoing: [] as any[], incoming: [] as any[] };
  }

  const visibleNodeIds = new Set(filteredNodes.value.map(n => n.id));
  const outgoing: { sourceId: string; targetId: string; targetTab: string }[] = [];
  const incoming: { sourceId: string; targetId: string; sourceTab: string }[] = [];

  for (const edge of edges.value) {
    const sourceInTab = visibleNodeIds.has(edge.source);
    const targetInTab = visibleNodeIds.has(edge.target);

    if (sourceInTab && !targetInTab) {
      outgoing.push({
        sourceId: edge.source,
        targetId: edge.target,
        targetTab: editorStore.getNodeTab(edge.target)
      });
    }
    if (!sourceInTab && targetInTab) {
      incoming.push({
        sourceId: edge.source,
        targetId: edge.target,
        sourceTab: editorStore.getNodeTab(edge.source)
      });
    }
  }

  return { outgoing, incoming };
});

/**
 * Compute nodes for boxed-all view (one node per tab)
 */
const boxedAllNodes = computed<Node[]>(() => {
  if (!editorStore.isBoxedAllView) return [];

  const tabData = editorStore.getTabBoxData();
  const connections = editorStore.getCrossTabConnectionSummary();
  const layout = computeBoxedLayout(tabData, connections);

  return tabData.map(tab => ({
    id: `tabbox-${tab.tabId}`,
    type: 'tabBox',
    position: layout[tab.tabId] ?? { x: 0, y: 0 },
    data: tab
  }));
});

/**
 * Compute edges for boxed-all view (aggregated cross-tab connections)
 */
const boxedAllEdges = computed<Edge[]>(() => {
  if (!editorStore.isBoxedAllView) return [];

  const connections = editorStore.getCrossTabConnectionSummary();
  const edgeList: Edge[] = [];

  // Track edge indices between same tab pairs for parallel offset
  const pairCounts: Record<string, number> = {};

  for (const conn of connections) {
    const pairKey = `${conn.sourceTabId}->${conn.targetTabId}`;

    // Create one edge per actual connection (multiple parallel lines)
    for (let i = 0; i < conn.connectionCount; i++) {
      const edgeIndex = pairCounts[pairKey] || 0;
      pairCounts[pairKey] = edgeIndex + 1;

      // Calculate offset for parallel edges (spread them out)
      const totalEdges = conn.connectionCount;
      const offset = (edgeIndex - (totalEdges - 1) / 2) * 12;

      edgeList.push({
        id: `boxed-${pairKey}-${i}`,
        source: `tabbox-${conn.sourceTabId}`,
        target: `tabbox-${conn.targetTabId}`,
        type: 'smoothstep',
        style: {
          stroke: '#6b7280',
          strokeWidth: 2,
          strokeDasharray: '5,5'
        },
        // Store offset data for potential custom edge rendering
        data: { parallelIndex: edgeIndex, totalParallel: totalEdges, offset }
      });
    }
  }

  return edgeList;
});

/**
 * Compute nodes for hybrid view (main tree + tab boxes)
 */
const hybridMainNodes = computed<Node[]>(() => {
  if (!editorStore.isHybridView) return [];

  return nodes.value.filter(node => {
    const nodeTab = editorStore.getNodeTab(node.id);
    return nodeTab === TAB_DEFAULT;
  });
});

/**
 * Compute tab box nodes for hybrid view
 */
const hybridBoxNodes = computed<Node[]>(() => {
  if (!editorStore.isHybridView) return [];

  const tabBoxData = editorStore.getHybridTabBoxData();
  const persistedPositions = editorStore.getHybridBoxPositions();

  // Get main node positions for layout algorithm
  const mainNodePositions: Record<string, { x: number; y: number }> = {};
  for (const node of hybridMainNodes.value) {
    mainNodePositions[node.id] = node.position;
  }

  const layoutResult = computeHybridLayout({
    tabBoxes: tabBoxData,
    mainNodePositions,
    persistedPositions,
    mode: editorStore.hybridLayoutMode
  });

  return tabBoxData.map((tab: HybridTabBoxData) => ({
    id: `hybridbox-${tab.tabId}`,
    type: 'tabBox',
    position: layoutResult.boxPositions[tab.tabId] ?? { x: 0, y: 0 },
    draggable: true,
    data: {
      ...tab,
      isHybridMode: true
    }
  }));
});

/**
 * Compute edges within main tree for hybrid view
 */
const hybridMainEdges = computed<Edge[]>(() => {
  if (!editorStore.isHybridView) return [];

  const mainNodeIds = new Set(hybridMainNodes.value.map(n => n.id));

  return edges.value.filter(edge =>
    mainNodeIds.has(edge.source) && mainNodeIds.has(edge.target)
  );
});

/**
 * Compute edges connecting boxes to main nodes in hybrid view
 */
const hybridBoxToMainEdges = computed<Edge[]>(() => {
  if (!editorStore.isHybridView) return [];

  const detailedConnections = editorStore.getDetailedCrossTabConnections();
  const edgeList: Edge[] = [];

  for (const conn of detailedConnections) {
    const isMainToBox = conn.sourceTabId === TAB_DEFAULT;
    const isBoxToMain = conn.targetTabId === TAB_DEFAULT;

    if (isMainToBox) {
      // Main node -> Box
      edgeList.push({
        id: `hybrid-main-to-box-${conn.sourceNodeId}-${conn.targetTabId}-${conn.connectionType}`,
        source: conn.sourceNodeId,
        sourceHandle: conn.connectionType === 'next' ? undefined : conn.connectionType,
        target: `hybridbox-${conn.targetTabId}`,
        type: 'smoothstep',
        style: {
          stroke: '#6b7280',
          strokeWidth: 2
        }
      });
    } else if (isBoxToMain) {
      // Box -> Main node
      edgeList.push({
        id: `hybrid-box-to-main-${conn.sourceTabId}-${conn.targetNodeId}-${conn.connectionType}`,
        source: `hybridbox-${conn.sourceTabId}`,
        target: conn.targetNodeId,
        type: 'smoothstep',
        style: {
          stroke: '#6b7280',
          strokeWidth: 2
        }
      });
    }
  }

  return edgeList;
});

/**
 * Compute edges between boxes in hybrid view (non-main tabs)
 */
const hybridBoxToBoxEdges = computed<Edge[]>(() => {
  if (!editorStore.isHybridView) return [];

  // Use aggregated connections for box-to-box (same as boxed view)
  const connections = editorStore.getCrossTabConnectionSummary()
    .filter(c => c.sourceTabId !== TAB_DEFAULT && c.targetTabId !== TAB_DEFAULT);

  return connections.map(conn => ({
    id: `hybrid-box-${conn.sourceTabId}-${conn.targetTabId}`,
    source: `hybridbox-${conn.sourceTabId}`,
    target: `hybridbox-${conn.targetTabId}`,
    type: 'smoothstep',
    label: conn.connectionCount > 1 ? `${conn.connectionCount}` : undefined,
    labelStyle: { fontSize: 10 },
    style: {
      stroke: '#6b7280',
      strokeWidth: 2,
      strokeDasharray: '5,5'
    }
  }));
});

/**
 * Display nodes - switches based on view mode
 */
const displayNodes = computed<Node[]>(() => {
  if (editorStore.isBoxedAllView) {
    return boxedAllNodes.value;
  }
  if (editorStore.isHybridView) {
    return [...hybridMainNodes.value, ...hybridBoxNodes.value];
  }
  return filteredNodes.value;
});

/**
 * Display edges - switches based on view mode
 */
const displayEdges = computed<Edge[]>(() => {
  if (editorStore.isBoxedAllView) {
    return boxedAllEdges.value;
  }
  if (editorStore.isHybridView) {
    return [
      ...hybridMainEdges.value,
      ...hybridBoxToMainEdges.value,
      ...hybridBoxToBoxEdges.value
    ];
  }
  return filteredEdges.value;
});

// Track previous active tab for viewport save/restore
const previousTabId = ref<string>(editorStore.activeTabId);

/**
 * Handle node position and dimension changes
 */
function onNodesChange(changes: any[]) {
  for (const change of changes) {
    if (change.type === 'position' && change.position) {
      // Check if this is a hybrid box being dragged
      if (change.id.startsWith('hybridbox-')) {
        const tabId = change.id.replace('hybridbox-', '');
        editorStore.setHybridBoxPosition(tabId, { ...change.position });
      } else {
        nodePositions.value[change.id] = { ...change.position };
      }
    }
    if (change.type === 'dimensions' && change.dimensions) {
      nodeDimensions.value[change.id] = {
        width: change.dimensions.width,
        height: change.dimensions.height
      };
      projectStore.markDirty();
    }
  }
}

/**
 * Handle node selection
 */
function onNodeClick(event: NodeMouseEvent) {
  editorStore.selectLine(event.node.id);
  contextMenu.value.visible = false;
}

/**
 * Handle node right-click (context menu)
 */
function onNodeContextMenu(event: NodeMouseEvent) {
  event.event.preventDefault();
  // Handle both mouse and touch events
  const e = event.event;
  const clientX = 'clientX' in e ? e.clientX : (e as TouchEvent).touches?.[0]?.clientX ?? 0;
  const clientY = 'clientY' in e ? e.clientY : (e as TouchEvent).touches?.[0]?.clientY ?? 0;
  contextMenu.value = {
    visible: true,
    x: clientX,
    y: clientY,
    nodeId: event.node.id
  };
}

/**
 * Handle pane click (deselect)
 */
function onPaneClick() {
  editorStore.clearSelection();
  contextMenu.value.visible = false;
}

/**
 * Handle new connection
 */
function onConnect(connection: Connection) {
  if (!connection.source || !connection.target) return;

  const sourceHandle = connection.sourceHandle;

  if (sourceHandle && sourceHandle.startsWith('choice-')) {
    // Choice connection
    const choiceIndex = parseInt(sourceHandle.replace('choice-', ''), 10);
    const line = dialogStore.getLineById(connection.source);
    if (line?.choiceTargetIds && choiceIndex < line.choiceTargetIds.length) {
      dialogStore.updateChoice(connection.source, choiceIndex, line.choices?.[choiceIndex] ?? '', connection.target);
    }
  } else {
    // Regular next connection
    dialogStore.updateLine(connection.source, { nextId: connection.target });
  }
}

// Context menu actions
function addLineAfter() {
  if (contextMenu.value.nodeId) {
    const newLine = dialogStore.addLine(contextMenu.value.nodeId);
    // Connect parent to new line
    dialogStore.updateLine(contextMenu.value.nodeId, { nextId: newLine.id });
    // Position new node below the clicked node
    const parentPos = nodePositions.value[contextMenu.value.nodeId];
    if (parentPos) {
      nodePositions.value[newLine.id] = { x: parentPos.x, y: parentPos.y + 150 };
    }
    // Assign new node to active tab
    assignNewNodeToActiveTab(newLine.id);
    // Select the new line
    editorStore.selectLine(newLine.id);
  }
  contextMenu.value.visible = false;
}

/** Open tab choice popup for "Add Line After..." */
function openTabChoicePopup() {
  if (!contextMenu.value.nodeId) return;
  tabChoicePopup.value = {
    visible: true,
    x: contextMenu.value.x,
    y: contextMenu.value.y,
    sourceNodeId: contextMenu.value.nodeId
  };
  contextMenu.value.visible = false;
}

/** Handle tab selection from popup */
function handleTabChoiceSelect(tabId: string) {
  if (!tabChoicePopup.value.sourceNodeId) {
    tabChoicePopup.value.visible = false;
    return;
  }

  // Create new tab if requested
  let targetTabId = tabId;
  if (tabId === '__new__') {
    const name = `Tab ${editorStore.sortedTabs.length + 1}`;
    targetTabId = editorStore.createTab(name);
  }

  // Create the new line and link it as next
  const newLine = dialogStore.addLine(tabChoicePopup.value.sourceNodeId);
  dialogStore.updateLine(tabChoicePopup.value.sourceNodeId, { nextId: newLine.id });

  // Position new node below the clicked node
  const parentPos = nodePositions.value[tabChoicePopup.value.sourceNodeId];
  if (parentPos) {
    nodePositions.value[newLine.id] = { x: parentPos.x, y: parentPos.y + 150 };
  }

  // Assign to selected tab
  editorStore.assignNodeToTab(newLine.id, targetTabId);

  // Switch to that tab and select the new line
  editorStore.setActiveTab(targetTabId);
  editorStore.selectLine(newLine.id);

  tabChoicePopup.value.visible = false;
}

/** Close tab choice popup */
function closeTabChoicePopup() {
  tabChoicePopup.value.visible = false;
}

function deleteNode() {
  if (contextMenu.value.nodeId) {
    dialogStore.deleteLine(contextMenu.value.nodeId);
    editorStore.clearSelection();
  }
  contextMenu.value.visible = false;
}

function setAsStart() {
  if (contextMenu.value.nodeId) {
    const index = dialogStore.getLineIndex(contextMenu.value.nodeId);
    if (index >= 0) {
      dialogStore.clip.startIndex = index;
    }
  }
  contextMenu.value.visible = false;
}

// Close context menu on click outside
function closeContextMenu() {
  contextMenu.value.visible = false;
}

/**
 * Watch for clip changes (import, new project, open project)
 * and programmatically update Vue Flow's internal state
 */
watch(
  () => dialogStore.clip.lines,
  (newLines) => {
    // When lines change (especially after import), update Vue Flow
    // Seed positions for new nodes - check for explicit position requests first
    for (const line of newLines) {
      if (!nodePositions.value[line.id]) {
        // Check if properties panel requested a specific position (relative to parent)
        const posRequest = consumePositionRequest(line.id);
        if (posRequest) {
          const parentPos = nodePositions.value[posRequest.parentId];
          if (parentPos) {
            nodePositions.value[line.id] = { x: parentPos.x, y: parentPos.y + 150 };
            continue;
          }
        }
        // Fall back to computed tree layout
        nodePositions.value[line.id] = computedLayout.value[line.id] ?? { x: 50, y: newLines.indexOf(line) * 150 };
      }
    }

    // Remove positions and dimensions for deleted lines
    const lineIds = new Set(newLines.map(l => l.id));
    for (const id of Object.keys(nodePositions.value)) {
      if (!lineIds.has(id)) {
        delete nodePositions.value[id];
      }
    }
    for (const id of Object.keys(nodeDimensions.value)) {
      if (!lineIds.has(id)) {
        delete nodeDimensions.value[id];
      }
    }

    // Update Vue Flow's internal state
    setNodes(nodes.value);
    setEdges(edges.value);

    // Auto-size heights for new nodes
    nextTick(() => {
      autoSizeAllNodes();
    });

    // Track structural changes and handle viewport for new nodes
    const currentCount = newLines.length;
    const currentIds = new Set(newLines.map(l => l.id));
    const wasLineAdded = currentCount > previousLineCount.value;

    if (wasLineAdded) {
      // Assign new nodes to active tab
      for (const line of newLines) {
        if (!previousLineIds.value.has(line.id)) {
          assignNewNodeToActiveTab(line.id);
        }
      }

      setTimeout(() => {
        for (const line of newLines) {
          if (!previousLineIds.value.has(line.id)) {
            const pos = nodePositions.value[line.id];
            if (pos && !isPositionInViewport(pos)) {
              panToShowNode(pos);
            }
            break;
          }
        }
      }, 50);
    }

    previousLineCount.value = currentCount;
    previousLineIds.value = currentIds;
  },
  { deep: true }
);

/** Watch resize requests from other components (e.g., LineProperties) */
watch(
  resizeRequests,
  (requests) => {
    if ('__all__' in requests) {
      nextTick(() => autoSizeAllNodes());
    } else {
      for (const lineId of Object.keys(requests)) {
        nextTick(() => autoSizeNode(lineId));
      }
    }
  },
  { deep: true }
);

/** Watch navigation requests from Go To button in properties panel */
watch(
  () => navigationRequest.value,
  (request) => {
    if (!request) return;

    const { nodeId } = request;
    const nodeTab = editorStore.getNodeTab(nodeId);

    // Switch to node's tab (also exits special view modes)
    if (nodeTab !== editorStore.activeTabId) {
      editorStore.setActiveTab(nodeTab);
    }

    // Center viewport on node after tab switch renders
    nextTick(() => {
      const pos = nodePositions.value[nodeId];
      if (pos) {
        panToShowNode(pos);
      }
    });
  }
);

/** Sync positions and dimensions to project store for persistence */
watch(
  [nodePositions, nodeDimensions],
  () => {
    if (!projectStore.project.editorState) return;
    projectStore.project.editorState.nodePositions = { ...nodePositions.value };
    if (!projectStore.project.editorState.nodeDimensions) {
      projectStore.project.editorState.nodeDimensions = {};
    }
    projectStore.project.editorState.nodeDimensions = { ...nodeDimensions.value };
  },
  { deep: true }
);

/** Watch tab changes for viewport save/restore */
watch(
  () => editorStore.activeTabId,
  (newTabId, oldTabId) => {
    if (!projectStore.project.editorState) return;

    // Save current viewport for old tab
    if (oldTabId) {
      const viewport = getViewport();
      if (!projectStore.project.editorState.tabViewports) {
        projectStore.project.editorState.tabViewports = {};
      }
      projectStore.project.editorState.tabViewports[oldTabId] = {
        x: viewport.x,
        y: viewport.y,
        zoom: viewport.zoom
      };
    }

    // Restore viewport for new tab (or fit to view if first visit)
    nextTick(() => {
      const savedViewport = projectStore.project.editorState.tabViewports?.[newTabId];
      if (savedViewport) {
        setViewport(savedViewport, { duration: 200 });
      }
    });

    previousTabId.value = newTabId;
  }
);

/** Assign new nodes to active tab */
function assignNewNodeToActiveTab(nodeId: string): void {
  if (!editorStore.isShowAllView) {
    editorStore.assignNodeToTab(nodeId, editorStore.activeTabId);
  } else {
    // In show-all view, assign to default tab
    editorStore.assignNodeToTab(nodeId, TAB_DEFAULT);
  }
}

/** Handle tab deletion request */
function handleTabDeleteRequest(tabId: string): void {
  const nodesInTab = editorStore.getNodesInTab(tabId);
  if (nodesInTab.length > 0) {
    // Show modal to choose target tab
    tabDeleteModalId.value = tabId;
  } else {
    // No nodes, just delete
    editorStore.deleteTab(tabId);
  }
}

/** Confirm tab deletion with target for nodes */
function confirmTabDelete(targetTabId: string): void {
  if (!tabDeleteModalId.value) return;

  const nodesInTab = editorStore.getNodesInTab(tabDeleteModalId.value);
  if (nodesInTab.length > 0) {
    editorStore.assignNodesToTab(nodesInTab, targetTabId);
  }
  editorStore.deleteTab(tabDeleteModalId.value);
  tabDeleteModalId.value = null;
}

/** Cancel tab deletion */
function cancelTabDelete(): void {
  tabDeleteModalId.value = null;
}

/** Handle add new line to a specific tab (from TabBar context menu) */
function handleAddNewLineToTab(tabId: string): void {
  // Create a new disconnected line
  const newLine = dialogStore.addLine();

  // Position at a reasonable location (center of viewport or offset from existing nodes)
  const viewport = getViewport();
  const container = document.querySelector('.dialog-tree');
  if (container) {
    const { width, height } = container.getBoundingClientRect();
    const centerX = (-viewport.x + width / 2) / viewport.zoom;
    const centerY = (-viewport.y + height / 2) / viewport.zoom;
    nodePositions.value[newLine.id] = { x: centerX, y: centerY };
  } else {
    nodePositions.value[newLine.id] = { x: 100, y: 100 };
  }

  // Assign to the specified tab
  editorStore.assignNodeToTab(newLine.id, tabId);

  // Switch to that tab and select the new line
  editorStore.setActiveTab(tabId);
  editorStore.selectLine(newLine.id);
}
</script>

<template>
  <div class="dialog-tree-container">
    <!-- Tab Bar -->
    <TabBar @request-delete="handleTabDeleteRequest" @add-new-line="handleAddNewLineToTab" />

    <!-- Cross-tab connection indicator (top) - hidden in boxed/hybrid views -->
    <div v-if="!editorStore.isBoxedAllView && !editorStore.isHybridView && crossTabConnections.incoming.length > 0" class="cross-tab-indicator cross-tab-indicator--top">
      {{ crossTabConnections.incoming.length }} incoming
    </div>

    <div class="dialog-tree" @click="closeContextMenu">
      <VueFlow
        :nodes="displayNodes"
        :edges="displayEdges"
        :node-types="nodeTypes"
        :default-viewport="{ x: 0, y: 0, zoom: 1 }"
        :min-zoom="0.25"
        :max-zoom="2"
        :snap-to-grid="true"
        :snap-grid="[15, 15]"
        fit-view-on-init
        @nodes-change="onNodesChange"
        @node-click="onNodeClick"
        @node-context-menu="onNodeContextMenu"
        @pane-click="onPaneClick"
        @connect="onConnect"
      >
        <Controls />
        <MiniMap />
        <BoxedLegend />
      </VueFlow>

    <!-- Empty state - hidden in boxed/hybrid views -->
    <div v-if="!editorStore.isBoxedAllView && !editorStore.isHybridView && dialogStore.lineCount === 0" class="dialog-tree__empty">
      <p>No dialog lines yet</p>
      <button class="dialog-tree__add-btn" @click="dialogStore.addLine()">
        Add First Line
      </button>
    </div>

      <!-- Context menu - hidden in boxed/hybrid views -->
      <div
        v-if="!editorStore.isBoxedAllView && !editorStore.isHybridView && contextMenu.visible"
        class="dialog-tree__context-menu"
        :style="{ left: contextMenu.x + 'px', top: contextMenu.y + 'px' }"
        @click.stop
      >
        <button @click="addLineAfter">Add Line After</button>
        <button @click="openTabChoicePopup">Add line after (new tab)</button>
        <button @click="setAsStart">Set as Start</button>
        <hr />
        <button class="dialog-tree__context-menu--danger" @click="deleteNode">Delete</button>
      </div>
    </div>

    <!-- Cross-tab connection indicator (bottom) - hidden in boxed/hybrid views -->
    <div v-if="!editorStore.isBoxedAllView && !editorStore.isHybridView && crossTabConnections.outgoing.length > 0" class="cross-tab-indicator cross-tab-indicator--bottom">
      {{ crossTabConnections.outgoing.length }} outgoing
    </div>

    <!-- Tab Delete Modal -->
    <TabDeleteModal
      v-if="tabDeleteModalId"
      :tab-id="tabDeleteModalId"
      @close="cancelTabDelete"
      @confirm="confirmTabDelete"
    />

    <!-- Tab Choice Popup -->
    <TabChoicePopup
      v-if="tabChoicePopup.visible"
      :x="tabChoicePopup.x"
      :y="tabChoicePopup.y"
      @close="closeTabChoicePopup"
      @select="handleTabChoiceSelect"
    />
  </div>
</template>

<style scoped>
.dialog-tree-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  position: relative;
}

.dialog-tree {
  flex: 1;
  min-height: 0;
  position: relative;
  background: #f8fafc;
}

.cross-tab-indicator {
  padding: 4px 12px;
  background: #f59e0b;
  color: white;
  font-size: 11px;
  text-align: center;
  cursor: pointer;
  flex-shrink: 0;
}

.cross-tab-indicator:hover {
  background: #d97706;
}

.cross-tab-indicator--top {
  border-bottom: 1px solid #d97706;
}

.cross-tab-indicator--bottom {
  border-top: 1px solid #d97706;
}

.dialog-tree__empty {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  text-align: center;
  color: #6b7280;
}

.dialog-tree__add-btn {
  margin-top: 12px;
  padding: 8px 16px;
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
}

.dialog-tree__add-btn:hover {
  background: #2563eb;
}

.dialog-tree__context-menu {
  position: fixed;
  background: white;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  padding: 4px 0;
  min-width: 150px;
  z-index: 1000;
}

.dialog-tree__context-menu button {
  display: block;
  width: 100%;
  padding: 8px 16px;
  text-align: left;
  background: none;
  border: none;
  cursor: pointer;
  font-size: 13px;
  color: #374151;
}

.dialog-tree__context-menu button:hover {
  background: #f3f4f6;
}

.dialog-tree__context-menu hr {
  margin: 4px 0;
  border: none;
  border-top: 1px solid #e5e7eb;
}

.dialog-tree__context-menu--danger {
  color: #dc2626 !important;
}

.dialog-tree__context-menu--danger:hover {
  background: #fef2f2 !important;
}
</style>
