/**
 * Tree Layout Algorithm
 * Positions dialog nodes in a tree structure with horizontal sibling separation.
 */

import type { DialogLine } from '../types/dialog';

// Layout constants
export const LAYOUT = {
  NODE_WIDTH: 280,
  NODE_HEIGHT: 120,
  HORIZONTAL_GAP: 40,
  VERTICAL_GAP: 100,
  ROOT_Y: 50
} as const;

export type NodePosition = { x: number; y: number };
export type PositionMap = Record<string, NodePosition>;

/**
 * Build map from each node ID to its children IDs.
 */
function buildChildrenMap(lines: DialogLine[]): Map<string, string[]> {
  const map = new Map<string, string[]>();

  for (const line of lines) {
    const children: string[] = [];

    if (line.nextId) {
      children.push(line.nextId);
    }

    if (line.choiceTargetIds) {
      for (const targetId of line.choiceTargetIds) {
        if (targetId && !children.includes(targetId)) {
          children.push(targetId);
        }
      }
    }

    map.set(line.id, children);
  }

  return map;
}

/**
 * Calculate subtree width for each node (bottom-up).
 */
function calculateSubtreeWidths(
  nodeId: string,
  childrenMap: Map<string, string[]>,
  visited: Set<string>,
  widths: Map<string, number>
): number {
  if (visited.has(nodeId)) {
    return LAYOUT.NODE_WIDTH;
  }
  visited.add(nodeId);

  if (widths.has(nodeId)) {
    return widths.get(nodeId)!;
  }

  const children = childrenMap.get(nodeId) ?? [];

  if (children.length === 0) {
    widths.set(nodeId, LAYOUT.NODE_WIDTH);
    return LAYOUT.NODE_WIDTH;
  }

  let totalWidth = 0;
  for (let i = 0; i < children.length; i++) {
    const childId = children[i];
    if (childId) {
      totalWidth += calculateSubtreeWidths(childId, childrenMap, visited, widths);
    }
    if (i < children.length - 1) {
      totalWidth += LAYOUT.HORIZONTAL_GAP;
    }
  }

  const width = Math.max(LAYOUT.NODE_WIDTH, totalWidth);
  widths.set(nodeId, width);
  return width;
}

/**
 * Position nodes starting from root (top-down).
 */
function positionNodes(
  rootId: string,
  childrenMap: Map<string, string[]>,
  subtreeWidths: Map<string, number>,
  containerWidth: number
): PositionMap {
  const positions: PositionMap = {};
  const visited = new Set<string>();

  function position(id: string, centerX: number, y: number): void {
    if (visited.has(id)) return;
    visited.add(id);

    positions[id] = {
      x: centerX - LAYOUT.NODE_WIDTH / 2,
      y: y
    };

    const children = childrenMap.get(id) ?? [];
    if (children.length === 0) return;

    let totalChildWidth = 0;
    for (let i = 0; i < children.length; i++) {
      const cid = children[i];
      if (cid) {
        totalChildWidth += subtreeWidths.get(cid) ?? LAYOUT.NODE_WIDTH;
      }
      if (i < children.length - 1) {
        totalChildWidth += LAYOUT.HORIZONTAL_GAP;
      }
    }

    let childX = centerX - totalChildWidth / 2;
    const childY = y + LAYOUT.NODE_HEIGHT + LAYOUT.VERTICAL_GAP;

    for (const childId of children) {
      if (!childId) continue;
      const childWidth = subtreeWidths.get(childId) ?? LAYOUT.NODE_WIDTH;
      const childCenterX = childX + childWidth / 2;
      position(childId, childCenterX, childY);
      childX += childWidth + LAYOUT.HORIZONTAL_GAP;
    }
  }

  const rootCenterX = containerWidth / 2;
  position(rootId, rootCenterX, LAYOUT.ROOT_Y);

  return positions;
}

/**
 * Compute tree layout for dialog lines.
 */
export function computeTreeLayout(
  lines: DialogLine[],
  startIndex: number,
  containerWidth: number = 1200
): PositionMap {
  if (lines.length === 0) return {};

  const rootLine = lines[startIndex] ?? lines[0];
  if (!rootLine) return {};

  const rootId = rootLine.id;
  const childrenMap = buildChildrenMap(lines);

  const visited = new Set<string>();
  const widths = new Map<string, number>();
  calculateSubtreeWidths(rootId, childrenMap, visited, widths);

  const positions = positionNodes(rootId, childrenMap, widths, containerWidth);

  // Handle orphan nodes
  let orphanY = LAYOUT.ROOT_Y;
  for (const line of lines) {
    if (!positions[line.id]) {
      positions[line.id] = { x: 50, y: orphanY };
      orphanY += LAYOUT.NODE_HEIGHT + LAYOUT.VERTICAL_GAP;
    }
  }

  return positions;
}
