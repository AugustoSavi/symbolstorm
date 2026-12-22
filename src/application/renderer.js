/**
 * @fileoverview Presentation renderer - isometric projection and canvas rendering.
 *
 * The renderer takes world snapshots from GameEngine and renders them to a Canvas.
 * It handles:
 * - Isometric projection (world coordinates → screen coordinates)
 * - Canvas drawing with proper scaling and centering
 * - World terrain/grid rendering
 * - Entity rendering with camera culling (ASCII and Unicode glyphs)
 * - Mini life bars (hp ratio) drawn above player and enemy glyphs
 * - Transient attack effect animations (weapon shot rings and enemy contact rings)
 * - HUD and UI elements
 */

// Covers the 12px terrain glyph, including its ascent, descent, and horizontal bearing.
import { ATTACK_EFFECT_DURATION } from './effectAnimation.js';
import { getGlyphMetrics, GlyphEncoding } from '../domain/glyph/index.js';

const TERRAIN_CULL_PADDING = 16;

// Monospace advance is roughly 0.6em; used to center Unicode glyphs over cells
// without changing the legacy ASCII fillText coordinates.
const MONOSPACE_ADVANCE_RATIO = 0.6;
const UNICODE_FONT_FAMILY =
  '"DejaVu Sans Mono", "Noto Sans Symbols 2", "Segoe UI Symbol", "Apple Symbols", monospace';

// Mini life bar drawn above entity glyphs.
const LIFE_BAR_WIDTH = 24;
const LIFE_BAR_HEIGHT = 3;
const LIFE_BAR_OFFSET_ABOVE = 16;

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas - The canvas element to render to.
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.tileSize = 16; // Size of each logical grid cell in pixels
    this.offsetX = 0; // Horizontal offset for centering
    this.offsetY = 0; // Vertical offset for centering
    this.scale = 1; // Scale factor for high-DPI displays
    /** Camera center in world coordinates. */
    this.camera = { x: 0, y: 0 };
  }

  /**
   * Sizes the canvas in CSS pixels and its backing store in device pixels.
   * Call again on viewport or device pixel ratio changes. Reassigning the canvas
   * dimensions resets the context transform before the new scale is applied.
   * @param {number} width - Canvas width in CSS pixels
   * @param {number} height - Canvas height in CSS pixels
   * @param {number} [pixelRatio] - Device pixel ratio (defaults to the browser's ratio)
   */
  setup(width, height, pixelRatio = globalThis.window?.devicePixelRatio || 1) {
    if (!Number.isFinite(width) || width < 0 || !Number.isFinite(height) || height < 0) {
      throw new RangeError('Canvas dimensions must be finite and non-negative');
    }
    if (!Number.isFinite(pixelRatio) || pixelRatio <= 0) {
      throw new RangeError('Device pixel ratio must be finite and positive');
    }
    this.scale = pixelRatio;
    this.canvas.width = Math.round(width * pixelRatio);
    this.canvas.height = Math.round(height * pixelRatio);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.scale(pixelRatio, pixelRatio);
  }

  /**
   * Converts world coordinates (x, y) to screen coordinates using isometric projection.
   *
   * GDD section 11.1:
   *   screenX = (x - y) × tileWidth / 2 + centerX
   *   screenY = (x + y) × tileHeight / 2 + centerY
   *
   * @param {number} x - World X coordinate
   * @param {number} y - World Y coordinate
   * @returns {{x: number, y: number}} Screen coordinates in CSS pixels (unscaled)
   */
  toScreen(x, y) {
    const screenX = (x - y) * (this.tileSize / 2) + this.offsetX;
    const screenY = (x + y) * (this.tileSize / 2) + this.offsetY;
    return { x: screenX, y: screenY };
  }

  /**
   * Centers the camera on a world coordinate.
   * @param {number} x - World X coordinate
   * @param {number} y - World Y coordinate
   * @param {number} canvasWidth - Canvas width in pixels
   * @param {number} canvasHeight - Canvas height in pixels
   */
  centerCameraOn(x, y, canvasWidth, canvasHeight) {
    const screenCenterX = canvasWidth / 2;
    const screenCenterY = canvasHeight / 2;

    // Project world center to screen
    const projectedX = (x - y) * (this.tileSize / 2);
    const projectedY = (x + y) * (this.tileSize / 2);

    // Offset = center - projected
    this.offsetX = screenCenterX - projectedX;
    this.offsetY = screenCenterY - projectedY;
  }

  /**
   * Draws a single terrain tile glyph.
   * @param {string} symbol - The glyph character
   * @param {number} x - World X
   * @param {number} y - World Y
   * @param {string} color - CSS color string
   */
  drawTile(symbol, x, y, color = '#333333') {
    const { x: sx, y: sy } = this.toScreen(x, y);
    this.ctx.fillStyle = color;
    this.ctx.font = `12px monospace`;
    this.ctx.fillText(symbol, sx, sy);
  }

  /**
   * Draws an entity glyph, supporting both ASCII and Unicode glyphs.
   * ASCII glyphs keep the legacy left-aligned monospace rendering; Unicode
   * glyphs use a symbol-capable fallback stack and are centered within their
   * explicit cell width (1 narrow cell, 2 wide cells).
   * @param {string} symbol - The glyph symbol
   * @param {number} x - World X
   * @param {number} y - World Y
   * @param {string} color - CSS color string
   * @param {number} fontSize - Font size in pixels
   */
  drawEntity(symbol, x, y, color = '#ffffff', fontSize = 14) {
    const glyph = getGlyphMetrics(symbol);
    const { x: sx, y: sy } = this.toScreen(x, y);
    this.ctx.fillStyle = color;
    this.ctx.textBaseline = 'alphabetic';
    if (glyph.encoding === GlyphEncoding.ASCII) {
      this.ctx.font = `${fontSize}px monospace`;
      this.ctx.textAlign = 'start';
      this.ctx.fillText(symbol, sx, sy);
      return;
    }
    this.ctx.font = `${fontSize}px ${UNICODE_FONT_FAMILY}`;
    this.ctx.textAlign = 'center';
    const centerX = sx + glyph.cellWidth * fontSize * MONOSPACE_ADVANCE_RATIO * 0.5;
    this.ctx.fillText(symbol, centerX, sy);
    this.ctx.textAlign = 'start';
  }

  /**
   * Draws a mini life bar above an entity at world (x, y).
   * The bar is a track (dark) with a fill proportional to hp / maxHp.
   * @param {number} x World X of the entity.
   * @param {number} y World Y of the entity.
   * @param {number} ratio Health ratio in [0, 1] (hp / maxHp).
   * @param {Object} [options] Optional overrides: width (default 24), height (default 3), offsetAbove (default 4).
   * @throws {TypeError} If ratio is not a finite number.
   */
  drawMiniLifeBar(x, y, ratio, options = {}) {
    if (typeof ratio !== 'number' || !Number.isFinite(ratio)) {
      throw new TypeError('drawMiniLifeBar requires a finite numeric ratio');
    }
    const width = options.width ?? LIFE_BAR_WIDTH;
    const height = options.height ?? LIFE_BAR_HEIGHT;
    const offsetAbove = options.offsetAbove ?? LIFE_BAR_OFFSET_ABOVE;
    const clamped = Math.max(0, Math.min(1, ratio));
    const { x: sx, y: sy } = this.toScreen(x, y);
    const trackWidth = Math.round(width);
    const fillWidth = Math.round(trackWidth * clamped);
    const barY = sy - offsetAbove - height;
    // Track (background)
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    this.ctx.fillRect(sx - trackWidth / 2, barY, trackWidth, height);
    // Fill (health), proportional to the ratio
    this.ctx.fillStyle = '#4caf50';
    this.ctx.fillRect(sx - trackWidth / 2, barY, fillWidth, height);
  }

  /**
   * Draws a transient attack effect. Projectile weapons draw a glyph flying
   * toward the target, non-projectile hits draw a blood splatter, and contact
   * attacks fall back to an expanding ring.
   * @param {Object} effect - Effect descriptor recorded by the game.
   * @param {number} progress - 0..1 progress of the effect.
   */
  drawAttackEffect(effect, progress) {
    if (effect.type === 'projectile') {
      this.drawProjectile(effect, progress);
      return;
    }
    if (effect.type === 'blood') {
      this.drawBloodSplatter(effect, progress);
      return;
    }
    const { x, y } = effect;
    const { x: sx, y: sy } = this.toScreen(x, y);
    const radius =
      typeof effect.radius === 'number'
        ? Math.max(4, effect.radius * this.tileSize * (0.35 + 0.65 * progress))
        : 4 + progress * 14;
    this.ctx.beginPath();
    this.ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    this.ctx.strokeStyle = effect.color ?? `rgba(76, 175, 80, ${1 - progress})`;
    this.ctx.lineWidth = 2;
    this.ctx.stroke();
  }

  /**
   * Draws a projectile glyph travelling from the attacker to the target.
   * @param {Object} effect - {x, y, targetX, targetY, symbol, color}
   * @param {number} progress - 0..1 travel progress.
   */
  drawProjectile(effect, progress) {
    const { x, y, targetX, targetY, symbol = '*', color = '#ffd54f' } = effect;
    // Small fading trail behind the projectile.
    for (let i = 1; i <= 3; i += 1) {
      const trail = Math.max(0, progress - i * 0.07);
      const tx = x + (targetX - x) * trail;
      const ty = y + (targetY - y) * trail;
      const { x: sx, y: sy } = this.toScreen(tx, ty);
      this.ctx.fillStyle = `rgba(255, 213, 79, ${0.35 * (1 - progress)})`;
      this.ctx.fillRect(sx - 1, sy - 1, 3, 3);
    }
    const px = x + (targetX - x) * progress;
    const py = y + (targetY - y) * progress;
    this.drawEntity(symbol, px, py, color, 13);
  }

  /**
   * Draws a small red blood splatter expanding and fading on the target.
   * @param {Object} effect - {x, y, color}
   * @param {number} progress - 0..1 splatter progress.
   */
  drawBloodSplatter(effect, progress) {
    const { x, y } = effect;
    const { x: sx, y: sy } = this.toScreen(x, y);
    const alpha = 1 - progress;
    const droplets = 6;
    for (let i = 0; i < droplets; i += 1) {
      const angle = (i / droplets) * Math.PI * 2 + progress * 1.5;
      const distance = 3 + progress * 11;
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance * 0.65;
      this.ctx.fillStyle = `rgba(229, 57, 53, ${alpha})`;
      this.ctx.fillRect(sx + dx, sy + dy, 2, 2);
    }
    this.ctx.fillStyle = `rgba(198, 40, 40, ${alpha * 0.8})`;
    this.ctx.fillRect(sx - 2, sy - 2, 4, 4);
  }

  /**
   * Renders a game snapshot to the canvas.
   * @param {Object} snapshot - Game snapshot from GameEngine
   * @param {number} canvasWidth - Canvas width
   * @param {number} canvasHeight - Canvas height
   */
  render(snapshot, canvasWidth, canvasHeight) {
    // Clear canvas
    this.ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    // Center camera on player if available
    if (snapshot.player) {
      this.centerCameraOn(snapshot.player.x, snapshot.player.y, canvasWidth, canvasHeight);
    }

    // Draw world terrain (floor and obstacles)
    if (snapshot.world && snapshot.world.terrain) {
      const { width: worldWidth, height: worldHeight } = snapshot.world;
      const terrainColorMap = {
        floor: snapshot.world.floorColor ?? '#1a1a1a',
        wall: '#444444',
        water: '#2a4a6a',
        lava: '#4a1a00',
        tree: '#2a4a2a',
        rock: '#555555',
        portal: '#8a2be2',
        crystal: '#00ffff',
      };

      // Invert the projection for a padded screen rectangle. Intersecting its
      // diagonal bounds per row avoids scanning the entire world each frame.
      const halfTile = this.tileSize / 2;
      const minX = (-TERRAIN_CULL_PADDING - this.offsetX) / halfTile;
      const maxX = (canvasWidth + TERRAIN_CULL_PADDING - this.offsetX) / halfTile;
      const minY = (-TERRAIN_CULL_PADDING - this.offsetY) / halfTile;
      const maxY = (canvasHeight + TERRAIN_CULL_PADDING - this.offsetY) / halfTile;
      const firstRow = Math.max(0, Math.ceil((minY - maxX) / 2));
      const lastRow = Math.min(worldHeight - 1, Math.floor((maxY - minX) / 2));

      for (let y = firstRow; y <= lastRow; y++) {
        const firstColumn = Math.max(0, Math.ceil(y + minX), Math.ceil(minY - y));
        const lastColumn = Math.min(worldWidth - 1, Math.floor(y + maxX), Math.floor(maxY - y));
        for (let x = firstColumn; x <= lastColumn; x++) {
          const type = snapshot.world.terrain[y * worldWidth + x];
          const color = terrainColorMap[type] ?? '#1a1a1a';

          // Draw all tiles: obstacles get distinctive symbols, floor gets a subtle dot.
          let symbol;
          if (type === 'floor') {
            symbol = '·'; // middle dot for floor
          } else {
            symbol =
              type === 'wall'
                ? '#'
                : type === 'water'
                  ? '~'
                  : type === 'lava'
                    ? '!'
                    : type === 'tree'
                      ? 'T'
                      : type === 'rock'
                        ? '.'
                        : type === 'portal'
                          ? 'P'
                          : type === 'crystal'
                            ? 'o'
                            : '?';
          }
          this.drawTile(symbol, x, y, color);
        }
      }
    }

    // Draw player
    if (snapshot.player) {
      const { x, y, symbol, hp, maxHp } = snapshot.player;
      const { x: pSx, y: pSy } = this.toScreen(x, y);
      if (pSx >= 0 && pSx < canvasWidth && pSy >= 0 && pSy < canvasHeight) {
        this.drawEntity(symbol, x, y, '#ffffff', 16);
        // Mini life bar above the player, from its snapshot hp / maxHp.
        if (Number.isFinite(maxHp) && maxHp > 0 && Number.isFinite(hp)) {
          this.drawMiniLifeBar(x, y, hp / maxHp);
        }
      }
    }

    // Draw enemies
    for (const enemy of snapshot.enemies || []) {
      const { x, y, symbol } = enemy;
      const { x: eSx, y: eSy } = this.toScreen(x, y);
      if (eSx < 0 || eSx >= canvasWidth || eSy < 0 || eSy >= canvasHeight) {
        continue;
      }
      const archetypeColor = {
        swarm: '#f44336', // red
        runner: '#ff9800', // orange
        tank: '#9c27b0', // purple
        shooter: '#2196f3', // blue
        corruptor: '#9c27b0', // purple
        elite: '#ffeb3b', // yellow
        boss: '#f44336', // red
      };
      this.drawEntity(symbol, x, y, archetypeColor[enemy.archetype ?? 'swarm'] ?? '#f44336', 14);
      // Mini life bar above the enemy, from its snapshot hp / maxHp.
      if (Number.isFinite(enemy.maxHp) && enemy.maxHp > 0 && Number.isFinite(enemy.hp)) {
        this.drawMiniLifeBar(enemy.x, enemy.y, enemy.hp / enemy.maxHp);
      }
    }

    // Draw collectible pickups dropped by defeated enemies and world events.
    if (Array.isArray(snapshot.pickups)) {
      for (const pickup of snapshot.pickups) {
        const { x, y, symbol, color } = pickup;
        const { x: pSx, y: pSy } = this.toScreen(x, y);
        if (pSx < -16 || pSx > canvasWidth + 16 || pSy < -16 || pSy > canvasHeight + 16) {
          continue;
        }
        this.drawEntity(symbol ?? '+', x, y, color ?? '#ffeb3b', 13);
      }
    }

    // Draw telegraph/advanced effect zones below entity effects.
    if (Array.isArray(snapshot.effects)) {
      const time = typeof snapshot.time === 'number' ? snapshot.time : 0;
      for (const effect of snapshot.effects) {
        const elapsed = time - effect.t;
        if (elapsed < 0) continue;
        const duration = effect.duration ?? ATTACK_EFFECT_DURATION;
        const progress = Math.min(1, elapsed / duration);
        if (progress < 1) {
          this.drawAttackEffect(effect, progress);
        }
      }
    }
  }
}
