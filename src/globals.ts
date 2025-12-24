// Base dimensions for preview viewport
// Design team: adjust these values as needed
export const PREVIEW_CONFIG = {
  BASE_WIDTH: 1000,
  BASE_HEIGHT: 700,
} as const;

export const ASPECT_RATIO = PREVIEW_CONFIG.BASE_WIDTH / PREVIEW_CONFIG.BASE_HEIGHT;
