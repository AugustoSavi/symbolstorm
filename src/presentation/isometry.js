/**
 * @fileoverview Isometric projection utilities.
 *
 * Converts world coordinates (x, y) to screen pixels using the standard
 * isometric projection:
 *   screenX = (worldX - worldY) * scale / 2 + offsetX
 *   screenY = (worldX + worldY) * scale / 2 + offsetY
 *
 * This matches GDD section 11.1-11.2 formulas:
 *   screenX = (x - y) × tileWidth / 2
 *   screenY = (x + y) × tileHeight / 2
 */

export function projectToScreen(x, y, scale = 1, offsetX = 0, offsetY = 0) {
  return {
    x: ((x - y) * scale) / 2 + offsetX,
    y: ((x + y) * scale) / 2 + offsetY,
  };
}

// ---------------------------------------------------------------------------
// Grid helpers
// ---------------------------------------------------------------------------

export const TILE_SIZE = 16;
