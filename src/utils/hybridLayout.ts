/**
 * Hybrid Layout Algorithm
 * Positions tab boxes in hybrid view - either near connected main nodes
 * or in a left column based on layout mode.
 */

import type { HybridTabBoxData, HybridLayoutMode } from '@/types';
import { computeBoxSize, BOXED_LAYOUT } from './boxedLayout';

export interface HybridLayoutInput {
  tabBoxes: HybridTabBoxData[];
  mainNodePositions: Record<string, { x: number; y: number }>;
  persistedPositions: Record<string, { x: number; y: number }>;
  mode: HybridLayoutMode;
}

export interface HybridLayoutResult {
  boxPositions: Record<string, { x: number; y: number }>;
  mainTreeOffset: { x: number; y: number };
}

const HYBRID_LAYOUT = {
  BOX_MARGIN: 80,
  LEFT_COLUMN_WIDTH: 250,
  LEFT_COLUMN_GAP: 60,
  VERTICAL_GAP: 40,
  BOX_OFFSET_RIGHT: 320,
  NODE_WIDTH: 280
} as const;

/**
 * Calculate average position of connected main nodes
 */
function getAverageMainNodePosition(
  tabBox: HybridTabBoxData,
  mainNodePositions: Record<string, { x: number; y: number }>
): { x: number; y: number } | null {
  const connectedMainNodes = [
    ...tabBox.outgoingToMain,
    ...tabBox.incomingFromMain
  ];

  if (connectedMainNodes.length === 0) return null;

  let sumX = 0, sumY = 0, count = 0;
  for (const nodeId of connectedMainNodes) {
    const pos = mainNodePositions[nodeId];
    if (pos) {
      sumX += pos.x;
      sumY += pos.y;
      count++;
    }
  }

  if (count === 0) return null;
  return { x: sumX / count, y: sumY / count };
}

/**
 * Check if two rectangles overlap
 */
function rectanglesOverlap(
  r1: { x: number; y: number; width: number; height: number },
  r2: { x: number; y: number; width: number; height: number },
  padding: number
): boolean {
  return !(
    r1.x + r1.width + padding < r2.x ||
    r2.x + r2.width + padding < r1.x ||
    r1.y + r1.height + padding < r2.y ||
    r2.y + r2.height + padding < r1.y
  );
}

/**
 * Compute freeform layout - boxes near connected main nodes
 */
function computeFreeformLayout(input: HybridLayoutInput): HybridLayoutResult {
  const boxPositions: Record<string, { x: number; y: number }> = {};
  const placedBoxes: { tabId: string; x: number; y: number; width: number; height: number }[] = [];

  // Find rightmost edge of main tree
  let mainTreeRightEdge = 0;
  for (const pos of Object.values(input.mainNodePositions)) {
    mainTreeRightEdge = Math.max(mainTreeRightEdge, pos.x + HYBRID_LAYOUT.NODE_WIDTH);
  }

  for (const tabBox of input.tabBoxes) {
    const { width, height } = computeBoxSize(tabBox.nodeCount);

    // Check for persisted position first
    const persisted = input.persistedPositions[tabBox.tabId];
    if (persisted) {
      boxPositions[tabBox.tabId] = persisted;
      placedBoxes.push({ tabId: tabBox.tabId, ...persisted, width, height });
      continue;
    }

    const avgPos = getAverageMainNodePosition(tabBox, input.mainNodePositions);

    let targetX: number, targetY: number;

    if (avgPos) {
      // Place to the right of connected main nodes
      targetX = avgPos.x + HYBRID_LAYOUT.BOX_OFFSET_RIGHT;
      targetY = avgPos.y;
    } else {
      // Isolated box - place below and to the right of main tree
      targetX = mainTreeRightEdge + HYBRID_LAYOUT.BOX_MARGIN;
      targetY = BOXED_LAYOUT.START_Y + placedBoxes.length * (height + HYBRID_LAYOUT.VERTICAL_GAP);
    }

    // Check for collisions with already placed boxes
    let collision = true;
    let attempts = 0;
    while (collision && attempts < 20) {
      collision = false;
      for (const placed of placedBoxes) {
        if (rectanglesOverlap(
          { x: targetX, y: targetY, width, height },
          placed,
          HYBRID_LAYOUT.VERTICAL_GAP
        )) {
          // Collision detected - move down
          targetY = placed.y + placed.height + HYBRID_LAYOUT.VERTICAL_GAP;
          collision = true;
          break;
        }
      }
      attempts++;
    }

    boxPositions[tabBox.tabId] = { x: targetX, y: targetY };
    placedBoxes.push({ tabId: tabBox.tabId, x: targetX, y: targetY, width, height });
  }

  return { boxPositions, mainTreeOffset: { x: 0, y: 0 } };
}

/**
 * Compute left column layout - all boxes stacked on left
 */
function computeLeftColumnLayout(input: HybridLayoutInput): HybridLayoutResult {
  const boxPositions: Record<string, { x: number; y: number }> = {};

  let currentY = BOXED_LAYOUT.START_Y;

  for (const tabBox of input.tabBoxes) {
    const { height } = computeBoxSize(tabBox.nodeCount);

    // Check for persisted position first (only Y is respected in column mode)
    const persisted = input.persistedPositions[tabBox.tabId];
    if (persisted) {
      boxPositions[tabBox.tabId] = {
        x: BOXED_LAYOUT.ISOLATED_OFFSET_X,
        y: persisted.y
      };
    } else {
      boxPositions[tabBox.tabId] = {
        x: BOXED_LAYOUT.ISOLATED_OFFSET_X,
        y: currentY
      };
    }

    currentY += height + HYBRID_LAYOUT.VERTICAL_GAP;
  }

  // Main tree offset to make room for left column
  const mainTreeOffset = {
    x: HYBRID_LAYOUT.LEFT_COLUMN_WIDTH + HYBRID_LAYOUT.LEFT_COLUMN_GAP,
    y: 0
  };

  return { boxPositions, mainTreeOffset };
}

/**
 * Main entry point - compute hybrid layout
 */
export function computeHybridLayout(input: HybridLayoutInput): HybridLayoutResult {
  if (input.tabBoxes.length === 0) {
    return { boxPositions: {}, mainTreeOffset: { x: 0, y: 0 } };
  }

  if (input.mode === 'left-column') {
    return computeLeftColumnLayout(input);
  }

  return computeFreeformLayout(input);
}
