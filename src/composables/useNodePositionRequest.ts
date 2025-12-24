/**
 * Composable for cross-component node position requests.
 * LineProperties writes parent info, DialogTree reads and calculates positions.
 */
import { ref, readonly } from 'vue';

interface PositionRequest {
  parentId: string;
}

// Singleton: pending position requests keyed by new node ID
const pendingPositions = ref<Record<string, PositionRequest>>({});

export function useNodePositionRequest() {
  /** Request position calculation for a new child node */
  function requestChildPosition(parentId: string, newNodeId: string): void {
    pendingPositions.value[newNodeId] = { parentId };
  }

  /** Consume and clear a pending position request */
  function consumePositionRequest(nodeId: string): PositionRequest | undefined {
    const request = pendingPositions.value[nodeId];
    if (request) {
      delete pendingPositions.value[nodeId];
    }
    return request;
  }

  return {
    pendingPositions: readonly(pendingPositions),
    requestChildPosition,
    consumePositionRequest
  };
}
