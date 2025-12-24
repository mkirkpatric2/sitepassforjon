/**
 * Text height measurement utility for auto-sizing dialog nodes.
 */

// Constants matching DialogNode.vue styling
const DEFAULT_WIDTH = 200;
const BASE_FONT_SIZE = 13;
const SCALE_RATE = 0.5;
const MAX_FONT_SIZE = 20;
const LINE_HEIGHT = 1.4;
const NODE_PADDING = 12;
const HEADER_HEIGHT = 28;
const CHOICES_HEIGHT = 36;
const MIN_HEIGHT = 50;
const MAX_HEIGHT = 400;

/** Calculate font size for a given node width (matches DialogNode.vue) */
export function calculateFontSize(width: number): number {
  if (width <= DEFAULT_WIDTH) return BASE_FONT_SIZE;
  const scaled = BASE_FONT_SIZE * (1 + ((width - DEFAULT_WIDTH) / DEFAULT_WIDTH) * SCALE_RATE);
  return Math.min(scaled, MAX_FONT_SIZE);
}

export interface MeasureOptions {
  text: string;
  width: number;
  hasChoices: boolean;
}

export interface MeasureResult {
  height: number;
  truncated: boolean;
}

/**
 * Measure required height for text at a given node width.
 * Returns height clamped to [MIN_HEIGHT, MAX_HEIGHT].
 */
export function measureTextHeight(options: MeasureOptions): MeasureResult {
  const { text, width, hasChoices } = options;

  const contentWidth = width - (NODE_PADDING * 2);
  const fontSize = calculateFontSize(width);

  // Create offscreen measurement element
  const measurer = document.createElement('div');
  measurer.style.cssText = `
    position: absolute;
    visibility: hidden;
    width: ${contentWidth}px;
    font-size: ${fontSize}px;
    line-height: ${LINE_HEIGHT};
    word-break: break-word;
    white-space: pre-wrap;
    font-family: inherit;
  `;
  measurer.textContent = text || '(empty)';
  document.body.appendChild(measurer);

  const textHeight = measurer.scrollHeight;
  document.body.removeChild(measurer);

  // Calculate total height
  let totalHeight = NODE_PADDING * 2 + HEADER_HEIGHT + textHeight;
  if (hasChoices) {
    totalHeight += CHOICES_HEIGHT;
  }

  const clampedHeight = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, totalHeight));
  const truncated = totalHeight > MAX_HEIGHT;

  return { height: clampedHeight, truncated };
}

/** Batch measure heights for multiple nodes */
export function measureNodeHeights(
  lines: Array<{ id: string; text: string; choices?: string[] }>,
  widths: Record<string, number>,
  defaultWidth: number = DEFAULT_WIDTH
): Record<string, number> {
  const heights: Record<string, number> = {};

  for (const line of lines) {
    const width = widths[line.id] ?? defaultWidth;
    const result = measureTextHeight({
      text: line.text,
      width,
      hasChoices: (line.choices?.length ?? 0) > 0
    });
    heights[line.id] = result.height;
  }

  return heights;
}
