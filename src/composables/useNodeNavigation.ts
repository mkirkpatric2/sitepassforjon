/**
 * Composable for cross-component node navigation requests.
 * LineProperties writes target node, DialogTree watches and centers viewport.
 */
import { ref, readonly } from 'vue';

interface NavigationRequest {
  nodeId: string;
  timestamp: number;
}

// Singleton: navigation request state
const navigationRequest = ref<NavigationRequest | null>(null);

export function useNodeNavigation() {
  /** Request navigation to a specific node */
  function requestNavigateToNode(nodeId: string): void {
    navigationRequest.value = { nodeId, timestamp: Date.now() };
  }

  return {
    navigationRequest: readonly(navigationRequest),
    requestNavigateToNode
  };
}
