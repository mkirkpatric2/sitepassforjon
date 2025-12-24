/**
 * Boxed Layout Algorithm
 * Positions tab boxes in a top-to-bottom layered layout for boxed-all view.
 */

import type { TabBoxNodeData, CrossTabConnection } from '@/types';

export const BOXED_LAYOUT = {
  BASE_WIDTH: 150,
  BASE_HEIGHT: 100,
  SCALE_FACTOR: 15,
  HORIZONTAL_GAP: 200,
  VERTICAL_GAP: 150,
  ISOLATED_OFFSET_X: 50,
  START_Y: 50
} as const;

export type BoxedNodePosition = { x: number; y: number };
export type BoxedPositionMap = Record<string, BoxedNodePosition>;

/**
 * Compute box dimensions based on node count
 */
export function computeBoxSize(nodeCount: number): { width: number; height: number } {
  const scale = Math.sqrt(Math.max(1, nodeCount));
  return {
    width: BOXED_LAYOUT.BASE_WIDTH + scale * BOXED_LAYOUT.SCALE_FACTOR,
    height: BOXED_LAYOUT.BASE_HEIGHT + scale * BOXED_LAYOUT.SCALE_FACTOR * 0.6
  };
}

/**
 * Build adjacency sets from cross-tab connections
 */
function buildAdjacency(connections: CrossTabConnection[]): {
  outgoing: Map<string, Set<string>>;
  incoming: Map<string, Set<string>>;
} {
  const outgoing = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();

  for (const conn of connections) {
    if (!outgoing.has(conn.sourceTabId)) {
      outgoing.set(conn.sourceTabId, new Set());
    }
    outgoing.get(conn.sourceTabId)!.add(conn.targetTabId);

    if (!incoming.has(conn.targetTabId)) {
      incoming.set(conn.targetTabId, new Set());
    }
    incoming.get(conn.targetTabId)!.add(conn.sourceTabId);
  }

  return { outgoing, incoming };
}

/**
 * Assign layers using BFS from root nodes (tabs with no incoming edges)
 */
function assignLayers(
  tabIds: string[],
  outgoing: Map<string, Set<string>>,
  incoming: Map<string, Set<string>>
): Map<string, number> {
  const layers = new Map<string, number>();

  // Find root tabs (no incoming cross-tab edges)
  const roots = tabIds.filter(id => !incoming.has(id) || incoming.get(id)!.size === 0);

  // If no roots found (cycle), pick first connected tab
  const connectedTabs = new Set([...outgoing.keys(), ...incoming.keys()]);
  if (roots.length === 0 && connectedTabs.size > 0) {
    roots.push([...connectedTabs][0]!);
  }

  // BFS to assign layers
  const queue: { id: string; layer: number }[] = roots.map(id => ({ id, layer: 0 }));
  const visited = new Set<string>();

  while (queue.length > 0) {
    const { id, layer } = queue.shift()!;

    if (visited.has(id)) {
      // Update layer if we found a longer path
      if (layers.get(id)! < layer) {
        layers.set(id, layer);
      }
      continue;
    }

    visited.add(id);
    layers.set(id, layer);

    const targets = outgoing.get(id);
    if (targets) {
      for (const targetId of targets) {
        queue.push({ id: targetId, layer: layer + 1 });
      }
    }
  }

  return layers;
}

/**
 * Compute positions for tab boxes in boxed-all view
 */
export function computeBoxedLayout(
  tabs: TabBoxNodeData[],
  connections: CrossTabConnection[]
): BoxedPositionMap {
  if (tabs.length === 0) return {};

  const positions: BoxedPositionMap = {};
  const { outgoing, incoming } = buildAdjacency(connections);

  // Identify isolated tabs (no cross-tab connections)
  const connectedTabs = new Set([...outgoing.keys(), ...incoming.keys()]);
  const isolatedTabs = tabs.filter(t => !connectedTabs.has(t.tabId));
  const connectedTabData = tabs.filter(t => connectedTabs.has(t.tabId));

  // Assign layers to connected tabs
  const layers = assignLayers(
    connectedTabData.map(t => t.tabId),
    outgoing,
    incoming
  );

  // Group connected tabs by layer
  const layerGroups = new Map<number, TabBoxNodeData[]>();
  for (const tab of connectedTabData) {
    const layer = layers.get(tab.tabId) ?? 0;
    if (!layerGroups.has(layer)) {
      layerGroups.set(layer, []);
    }
    layerGroups.get(layer)!.push(tab);
  }

  // Position connected tabs by layer
  const sortedLayers = [...layerGroups.keys()].sort((a, b) => a - b);
  let currentY = BOXED_LAYOUT.START_Y;

  // Calculate max layer width for centering
  let maxLayerWidth = 0;
  for (const layer of sortedLayers) {
    const tabsInLayer = layerGroups.get(layer)!;
    let layerWidth = 0;
    for (const tab of tabsInLayer) {
      const { width } = computeBoxSize(tab.nodeCount);
      layerWidth += width;
    }
    layerWidth += (tabsInLayer.length - 1) * BOXED_LAYOUT.HORIZONTAL_GAP;
    maxLayerWidth = Math.max(maxLayerWidth, layerWidth);
  }

  // Start X for centered layout (leave room for isolated tabs on left)
  const isolatedColumnWidth = isolatedTabs.length > 0 ? 250 : 0;
  const centeredStartX = isolatedColumnWidth + 100;

  for (const layer of sortedLayers) {
    const tabsInLayer = layerGroups.get(layer)!;

    // Calculate total width of this layer
    let totalWidth = 0;
    for (const tab of tabsInLayer) {
      const { width } = computeBoxSize(tab.nodeCount);
      totalWidth += width;
    }
    totalWidth += (tabsInLayer.length - 1) * BOXED_LAYOUT.HORIZONTAL_GAP;

    // Center the layer
    let x = centeredStartX + (maxLayerWidth - totalWidth) / 2;
    let maxHeight = 0;

    for (const tab of tabsInLayer) {
      const { width, height } = computeBoxSize(tab.nodeCount);
      positions[tab.tabId] = { x, y: currentY };
      x += width + BOXED_LAYOUT.HORIZONTAL_GAP;
      maxHeight = Math.max(maxHeight, height);
    }

    currentY += maxHeight + BOXED_LAYOUT.VERTICAL_GAP;
  }

  // Position isolated tabs on the left
  let isolatedY = BOXED_LAYOUT.START_Y;
  for (const tab of isolatedTabs) {
    const { height } = computeBoxSize(tab.nodeCount);
    positions[tab.tabId] = { x: BOXED_LAYOUT.ISOLATED_OFFSET_X, y: isolatedY };
    isolatedY += height + BOXED_LAYOUT.VERTICAL_GAP;
  }

  return positions;
}
