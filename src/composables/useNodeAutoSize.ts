/**
 * Composable for cross-component node auto-size requests.
 * LineProperties writes to this, DialogTree watches and recalculates heights.
 */
import { ref, readonly } from 'vue';

// Singleton: resize request counter (increment triggers watchers)
const resizeRequests = ref<Record<string, number>>({});

export function useNodeAutoSize() {
  /** Request a height recalculation for a specific line */
  function requestResize(lineId: string): void {
    resizeRequests.value[lineId] = Date.now();
  }

  /** Request height recalculation for all nodes */
  function requestResizeAll(): void {
    resizeRequests.value = { __all__: Date.now() };
  }

  return {
    resizeRequests: readonly(resizeRequests),
    requestResize,
    requestResizeAll
  };
}
